"""Import mahasiswa dari Excel dalam dua langkah: periksa, lalu simpan."""
from flask_login import current_user

from ..extensions import db
from ..models import Import, Student
from ..models.people import STUDENT_STATUS
from ..utils.errors import Conflict, ValidationError
from ..utils.validation import Choice, Int, Str, validate
from . import audit, tabular

MAX_ROWS = 2000
COLUMNS = {"NIM": "nim", "Nama": "name", "Email": "email", "Telepon": "phone",
           "Program Studi": "program", "Angkatan": "entry_year", "Status": "status"}

STUDENT_SCHEMA = {
    "nim": Str(required=True, max=20, pattern=r"[A-Za-z0-9.\-]+", message="Hanya huruf, angka, titik, dan strip."),
    "name": Str(required=True, max=120),
    "email": Str(max=120, email=True),
    "phone": Str(max=20, pattern=r"[0-9+\-\s()]+", message="Nomor telepon tidak valid."),
    "program": Str(required=True, max=80),
    "entry_year": Int(required=True, min=1980, max=2100),
    "status": Choice(STUDENT_STATUS, default="aktif"),
}


def _read(upload):
    if not upload or not upload.filename:
        raise ValidationError({"file": "Pilih berkas Excel."})
    frame = tabular.read(upload.filename, upload.read(), ("xlsx",), MAX_ROWS)
    missing = [name for name in COLUMNS if name not in frame.columns]
    if missing:
        raise ValidationError({"file": "Kolom belum ada: " + ", ".join(missing)})
    return frame[list(COLUMNS)].rename(columns=COLUMNS)


def check(upload):
    frame = _read(upload)
    known_nim = {value.lower() for value in db.session.scalars(db.select(Student.nim))}
    known_email = {value.lower() for value in db.session.scalars(db.select(Student.email)) if value}
    rows, errors = [], []
    for index, record in zip(frame.index, frame.to_dict("records")):
        line = int(index) + 2  # Baris 1 di Excel adalah judul kolom.
        try:
            row = validate(STUDENT_SCHEMA, {**record, "status": record["status"].strip().lower()})
            problems = {}
            if row["nim"].lower() in known_nim:
                problems["nim"] = "NIM sudah terdaftar atau ganda di berkas."
            if row["email"] and row["email"].lower() in known_email:
                problems["email"] = "Email sudah terdaftar atau ganda di berkas."
            if problems:
                raise ValidationError(problems)
        except ValidationError as error:
            errors.append({"row": line, "fields": error.fields})
            continue
        known_nim.add(row["nim"].lower())
        if row["email"]:
            known_email.add(row["email"].lower())
        rows.append(row)
    item = Import(user_id=current_user.id, filename=upload.filename[-160:], total_rows=len(frame),
                  valid_rows=len(rows), rows=rows, errors=errors, status="validated" if rows else "rejected")
    db.session.add(item)
    db.session.flush()
    audit.record("import", "periksa_import", f"{item.filename}: {len(rows)} baris valid, {len(errors)} baris bermasalah")
    return item


def commit(item):
    if item.kind != "mahasiswa" or item.status != "validated":
        raise Conflict("Import ini sudah disimpan atau tidak memiliki baris valid.")
    nims = [row["nim"] for row in item.rows]
    emails = [row["email"] for row in item.rows if row["email"]]
    clash = db.session.scalars(db.select(Student.nim).where(
        db.or_(Student.nim.in_(nims), Student.email.in_(emails)))).all()
    if clash:
        raise Conflict("Data berubah sejak diperiksa. Unggah ulang berkas. NIM bentrok: " + ", ".join(clash[:5]))
    db.session.add_all(Student(**row) for row in item.rows)
    item.status, item.rows = "committed", None
    db.session.flush()
    audit.record("import", "simpan_import", f"{item.valid_rows} mahasiswa dari {item.filename} disimpan")
    return item.valid_rows
