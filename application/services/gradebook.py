"""Membaca nilai dan presensi dari berkas Excel atau CSV.

Dipakai oleh dua jalur: unggahan di halaman kelas (periksa dulu, lalu simpan) dan folder data/masuk yang dibaca worker.
Baris bermasalah dilewati dan ditulis di laporan. Sel kosong berarti belum dinilai, bukan nol.
"""
from datetime import time
from decimal import Decimal, InvalidOperation

from ..extensions import db
from ..models import Class, Course, Enrollment, GradeComponent, Import, Meeting, Semester
from ..utils.clock import now, today
from ..utils.errors import AppError, Conflict, ValidationError
from . import alerts, attendance, audit, exporting, grading, reports, settings, storage, tabular

STATUS = {"h": "hadir", "hadir": "hadir", "i": "izin", "izin": "izin", "s": "sakit", "sakit": "sakit",
          "a": "alpa", "alpa": "alpa", "alpha": "alpa", "alfa": "alpa"}
COURSE, CLASS, NIM, NAME = "Kode MK", "Kelas", "NIM", "Nama"
MEETING, STATE, NOTE, TIME = "Pertemuan", "Status", "Keterangan", "Waktu"


def detect(columns):
    """Kenali jenis berkas dari judul kolomnya."""
    known = {column.lower() for column in columns}
    if NIM.lower() not in known:
        raise ValidationError({"file": "Kolom NIM tidak ditemukan."})
    return "presensi" if {MEETING.lower(), STATE.lower()} <= known else "nilai"


class _Directory:
    """Kelas, komponen, peserta, dan pertemuan yang boleh diisi oleh berkas ini."""

    def __init__(self, klass=None):
        self.fixed, self.cache = klass, {}

    def find(self, row):
        if self.fixed:
            course, code = row.get(COURSE.lower()), row.get(CLASS.lower())
            if (course and course.lower() != self.fixed.course.code.lower()) or (code and code.lower() != self.fixed.code.lower()):
                raise ValueError(f"Baris ini untuk kelas lain. Berkas ini hanya untuk {self.fixed.label}.")
            return self.load(self.fixed)
        course, code = row.get(COURSE.lower(), ""), row.get(CLASS.lower(), "")
        if not course or not code:
            raise ValueError(f"Isi kolom {COURSE} dan {CLASS}.")
        key = (course.lower(), code.lower())
        if key not in self.cache:
            found = db.session.scalar(db.select(Class).join(Course).join(Semester).where(
                Semester.is_active.is_(True), Course.code == course, Class.code == code))
            self.cache[key] = self.load(found) if found else None
        if self.cache[key] is None:
            raise ValueError(f"Kelas {course} {code} tidak ada di semester aktif.")
        return self.cache[key]

    def load(self, klass):
        key = ("id", klass.id)
        if key not in self.cache:
            members = {e.student.nim.lower(): e.id for e in db.session.scalars(
                db.select(Enrollment).where(Enrollment.class_id == klass.id).options(db.joinedload(Enrollment.student)))}
            self.cache[key] = {"klass": klass, "members": members, "components": {c.name.lower(): c for c in klass.components},
                               "meetings": {m.number: m for m in klass.meetings}, "skipped": set()}
        return self.cache[key]


def _score(text, name):
    try:
        value = Decimal(text.replace(",", "."))
        if not value.is_finite() or not 0 <= value <= 100:
            raise InvalidOperation
    except InvalidOperation:
        raise ValueError(f"{name} harus angka 0 sampai 100.") from None
    return value.quantize(grading.CENT)


def _grade_row(row, target, columns):
    scores = []
    for name in columns:
        component = target["components"].get(name.lower())
        if component is None or not row[name.lower()]:
            continue
        if component.assignments:
            target["skipped"].add(component.name)
            continue
        scores.append({"component_id": component.id, "score": str(_score(row[name.lower()], name))})
    if not scores:
        raise ValueError("Tidak ada nilai pada baris ini.")
    return {"scores": scores}


def _presence_row(row, target, columns):
    number, state = row[MEETING.lower()], STATUS.get(row[STATE.lower()].lower())
    meeting = target["meetings"].get(int(number)) if number.isdigit() else None
    if meeting is None:
        raise ValueError(f"Pertemuan {number or '(kosong)'} tidak ada di kelas ini.")
    if meeting.status == "batal":
        raise ValueError(f"Pertemuan {number} dibatalkan.")
    if meeting.date > today():
        raise ValueError(f"Pertemuan {number} belum berlangsung.")
    if state is None:
        raise ValueError("Status harus hadir, izin, sakit, atau alpa.")
    moment = row.get(TIME.lower()) or None
    if moment:
        try:
            moment = time.fromisoformat(moment.replace(".", ":")).strftime("%H:%M")
        except ValueError:
            raise ValueError("Format waktu harus JJ:MM.") from None
    return {"meeting_id": meeting.id, "status": state, "note": (row.get(NOTE.lower()) or "")[:160] or None, "arrived_at": moment}


def check(filename, content, kind=None, klass=None):
    """Kembalikan (jenis, baris valid, daftar masalah, jumlah baris)."""
    frame = tabular.read(filename, content)
    found = detect(frame.columns)
    if kind and found != kind:
        raise ValidationError({"file": f"Isi berkas adalah {found}, bukan {kind}."})
    columns = list(frame.columns)
    lowered = [column.lower() for column in columns]
    if len(set(lowered)) != len(lowered):
        raise ValidationError({"file": "Ada judul kolom yang sama."})
    if found == "nilai":
        names = {c.name.lower() for c in klass.components} if klass else {name.lower() for name in db.session.scalars(
            db.select(GradeComponent.name).join(Class).join(Semester).where(Semester.is_active.is_(True)).distinct())}
        if not names & set(lowered):
            raise ValidationError({"file": "Tidak ada kolom nilai yang cocok dengan komponen penilaian kelas."})
    directory, rows, errors, seen = _Directory(klass), [], [], set()
    for index, record in zip(frame.index, frame.to_dict("records")):
        row = {key.lower(): value for key, value in record.items()}
        try:
            target = directory.find(row)
            enrollment_id = target["members"].get(row[NIM.lower()].lower())
            if enrollment_id is None:
                raise ValueError(f"NIM {row[NIM.lower()] or '(kosong)'} bukan peserta {target['klass'].label}.")
            clean = (_grade_row if found == "nilai" else _presence_row)(row, target, columns)
            key = (enrollment_id, clean.get("meeting_id"))
            if key in seen:
                raise ValueError("Baris ganda untuk peserta yang sama.")
            seen.add(key)
            rows.append({"class_id": target["klass"].id, "enrollment_id": enrollment_id, **clean})
        except ValueError as error:
            errors.append({"row": int(index) + 2, "nim": row.get(NIM.lower(), ""), "fields": {"baris": str(error)}})
    for target in {id(t): t for t in directory.cache.values() if t}.values():
        errors += [{"row": 1, "nim": "", "fields": {"kolom": f"Kolom {name} untuk {target['klass'].label} dilewati karena nilainya dihitung dari tugas."}}
                   for name in sorted(target["skipped"])]
    return found, rows, errors, len(frame)


def preview(upload, kind, klass, user):
    """Langkah pertama di web: periksa tanpa mengubah nilai."""
    if not upload or not upload.filename:
        raise ValidationError({"file": "Pilih berkas Excel atau CSV."})
    _, rows, errors, total = check(upload.filename, upload.read(), kind, klass)
    item = Import(user_id=user.id, kind=kind, class_id=klass.id, filename=storage.clean_name(upload.filename), total_rows=total, valid_rows=len(rows),
                  rows=rows, errors=errors, status="validated" if rows else "rejected")
    db.session.add(item)
    db.session.flush()
    audit.record("import", f"periksa_{kind}", f"{item.filename}: {len(rows)} baris valid, {len(errors)} baris bermasalah")
    return item


def commit(item):
    """Langkah kedua di web."""
    if item.status != "validated":
        raise Conflict("Berkas ini sudah disimpan atau tidak memiliki baris valid.")
    return _apply(item, item.rows)


def process(filename, content, user_id=None):
    """Jalur worker: periksa, simpan, dan buat laporan dalam satu langkah."""
    item = Import(user_id=user_id, source="folder", filename=storage.clean_name(filename), status="rejected", errors=[])
    try:
        item.kind, rows, item.errors, item.total_rows = check(filename, content)
        item.valid_rows = len(rows)
    except AppError as error:
        item.kind, rows = "nilai", []
        item.errors = [{"row": 0, "nim": "", "fields": error.fields or {"file": error.message}}]
    db.session.add(item)
    db.session.flush()
    if rows:
        _apply(item, rows)
    else:
        audit.record("import", "berkas_ditolak", f"{item.filename} ditolak: {first_problem(item)}")
    return item


def first_problem(item):
    return next(iter(item.errors[0]["fields"].values())) if item.errors else "tidak ada baris valid"


def _apply(item, rows):
    groups = {}
    for row in rows:
        groups.setdefault(row["class_id"], []).append(row)
    classes = {klass.id: klass for klass in db.session.scalars(db.select(Class).where(Class.id.in_(groups)))}
    changed = 0
    if item.kind == "nilai":
        for class_id, entries in groups.items():
            changed += grading.save_scores(classes[class_id], [{"enrollment_id": e["enrollment_id"], "scores": [
                {"component_id": s["component_id"], "score": Decimal(s["score"])} for s in e["scores"]]} for e in entries], "berkas")
        alerts.check_grades(class_ids=list(groups))
    else:
        meetings = {}
        for row in rows:
            meetings.setdefault(row["meeting_id"], []).append({"enrollment_id": row["enrollment_id"], "status": row["status"], "note": row["note"],
                                                               "arrived_at": time.fromisoformat(row["arrived_at"]) if row["arrived_at"] else None})
        for meeting in db.session.scalars(db.select(Meeting).where(Meeting.id.in_(meetings)).order_by(Meeting.id)):
            attendance.save_meeting(meeting, meetings[meeting.id], check=False)
        alerts.check_attendance(class_ids=list(groups))
        changed = len(rows)
    item.status, item.rows = "committed", None
    item.class_id = next(iter(groups)) if len(groups) == 1 else None
    item.report = _report(item, list(classes.values()))
    db.session.flush()
    audit.record("import", f"simpan_{item.kind}", f"{item.filename}: {len(rows)} baris disimpan, {len(item.errors)} dilewati, laporan {item.report} dibuat")
    return changed


def _report(item, classes):
    """Laporan hasil dibuat otomatis setelah berkas diproses, dalam PDF dan Excel."""
    table, sections = (reports.grade_table if item.kind == "nilai" else reports.attendance_table)(classes)
    table["subtitle"] = f"Dibuat otomatis dari {item.filename}. {table['subtitle']}"
    if item.errors:
        sections = [*sections, {"title": "Baris yang dilewati", "columns": ["Baris", "NIM", "Alasan"],
                                "rows": [[e["row"], e["nim"], " ".join(e["fields"].values())] for e in item.errors]}]
    name = f"laporan-{item.kind}-{now():%Y%m%d-%H%M%S}-{item.id}"
    folder, institution = storage.folder("laporan"), settings.get("app.institution")
    storage.write(folder / f"{name}.xlsx", exporting.to_xlsx(table, institution, sections))
    storage.write(folder / f"{name}.pdf", exporting.to_pdf(table, institution, sections))
    return name


def _build_grade_excel_formulas(manual_components, scales, row_num, first_comp_col=5):
    """Membangun rumus Excel otomatis per baris mahasiswa untuk Nilai Akhir, Nilai Huruf, dan Kelulusan."""
    comp_count = len(manual_components)
    if comp_count == 0:
        return ()

    first_let = exporting.get_column_letter(first_comp_col)
    last_let = exporting.get_column_letter(first_comp_col + comp_count - 1)
    final_col_idx = first_comp_col + comp_count
    final_let = exporting.get_column_letter(final_col_idx)

    total_weight = sum(float(c.weight) for c in manual_components)
    divisor = total_weight if total_weight > 0 else 100.0
    weighted_terms = "+".join(
        f"{exporting.get_column_letter(first_comp_col + idx)}{row_num}*{float(comp.weight):g}"
        for idx, comp in enumerate(manual_components)
    )
    count_range = f"{first_let}{row_num}:{last_let}{row_num}"
    final_formula = exporting.Formula(
        f'=IF(COUNT({count_range})={comp_count}, ROUND(({weighted_terms})/{divisor:g}, 2), "")'
    )

    # Susun nested IF untuk konversi nilai huruf sesuai skala nilai aktif
    ordered_scales = sorted(scales, key=lambda s: float(s.min_score), reverse=True)
    if ordered_scales:
        letter_expr = '""'
        for sc in reversed(ordered_scales):
            safe_letter = str(sc.letter).replace('"', '""')
            letter_expr = f'IF({final_let}{row_num}>={float(sc.min_score):g}, "{safe_letter}", {letter_expr})'
        letter_formula = exporting.Formula(f'=IF({final_let}{row_num}="", "", {letter_expr})')

        passing_mins = [float(s.min_score) for s in ordered_scales if s.is_passing]
        pass_threshold = min(passing_mins) if passing_mins else 55.0
        pass_formula = exporting.Formula(
            f'=IF(COUNT({count_range})=0, "", IF({final_let}{row_num}="", "Belum lengkap", IF({final_let}{row_num}>={pass_threshold:g}, "Lulus", "Gagal")))'
        )
    else:
        letter_formula = exporting.Formula(f'=IF({final_let}{row_num}="", "", "-")')
        pass_formula = exporting.Formula(f'=IF({final_let}{row_num}="", "", "-")')

    return (final_formula, letter_formula, pass_formula)


def template(klass, kind):
    """Berkas siap isi berisi NIM, nama peserta kelas, serta rumus Excel otomatis."""
    members = db.session.scalars(db.select(Enrollment).where(Enrollment.class_id == klass.id).options(db.joinedload(Enrollment.student))).all()
    members.sort(key=lambda member: member.student.nim)
    head = [COURSE, CLASS, NIM, NAME]
    sheet_title = kind.title()

    if kind == "nilai":
        manual_components = [component for component in klass.components if not component.assignments]
        head += [component.name for component in manual_components]
        formula_cols = ()
        summary_metrics = []
        scales = settings.scales()

        if manual_components:
            formula_cols = (
                "Nilai Akhir (Otomatis)",
                "Nilai Huruf (Otomatis)",
                "Kelulusan (Otomatis)",
            )
            head += list(formula_cols)

        rows = []
        for idx, m in enumerate(members, start=2):
            base_row = [klass.course.code, klass.code, m.student.nim, m.student.name]
            if manual_components:
                base_row += [""] * len(manual_components)
                base_row += list(_build_grade_excel_formulas(manual_components, scales, idx, first_comp_col=5))
            rows.append(base_row)

        max_r = max(len(rows) + 1, 2)
        if manual_components:
            for c_idx, comp in enumerate(manual_components):
                c_let = exporting.get_column_letter(5 + c_idx)
                summary_metrics.append(
                    (f"Rata-rata {comp.name}", f"=IFERROR(ROUND(AVERAGE('{sheet_title}'!{c_let}2:{c_let}{max_r}), 2), 0)")
                )
            final_let = exporting.get_column_letter(5 + len(manual_components))
            pass_let = exporting.get_column_letter(5 + len(manual_components) + 2)
            summary_metrics += [
                ("Rata-rata Nilai Akhir", f"=IFERROR(ROUND(AVERAGE('{sheet_title}'!{final_let}2:{final_let}{max_r}), 2), 0)"),
                ("Nilai Akhir Tertinggi", f"=IFERROR(MAX('{sheet_title}'!{final_let}2:{final_let}{max_r}), 0)"),
                ("Nilai Akhir Terendah", f"=IFERROR(MIN('{sheet_title}'!{final_let}2:{final_let}{max_r}), 0)"),
                ("Jumlah Lulus", f'=COUNTIF(\'{sheet_title}\'!{pass_let}2:{pass_let}{max_r}, "Lulus")'),
                ("Jumlah Gagal", f'=COUNTIF(\'{sheet_title}\'!{pass_let}2:{pass_let}{max_r}, "Gagal")'),
            ]
        return exporting.sheet(sheet_title, head, rows, formula_columns=formula_cols, summary_metrics=summary_metrics)

    head += [MEETING, STATE, TIME, NOTE]
    waiting = [m for m in klass.meetings if m.status == "terjadwal" and m.date <= today()] or [m for m in klass.meetings if m.status == "berlangsung"][-1:]
    rows = [[klass.course.code, klass.code, m.student.nim, m.student.name, meeting.number, "hadir", "", ""] for meeting in waiting for m in members]
    max_r = max(len(rows) + 1, 201)
    st_rng = f"'{sheet_title}'!F2:F{max_r}"
    n_rng = f"'{sheet_title}'!C2:C{max_r}"
    presence_metrics = [
        ("Total Hadir", f'=COUNTIF({st_rng}, "hadir")+COUNTIF({st_rng}, "h")'),
        ("Total Izin", f'=COUNTIF({st_rng}, "izin")+COUNTIF({st_rng}, "i")'),
        ("Total Sakit", f'=COUNTIF({st_rng}, "sakit")+COUNTIF({st_rng}, "s")'),
        ("Total Alpa", f'=COUNTIF({st_rng}, "alpa")+COUNTIF({st_rng}, "a")'),
        (
            "Persentase Hadir (%)",
            f'=IF(COUNTA({n_rng})>0, ROUND((COUNTIF({st_rng}, "hadir")+COUNTIF({st_rng}, "h"))/COUNTA({n_rng})*100, 1), 0)',
        ),
    ]
    return exporting.sheet(sheet_title, head, rows, summary_metrics=presence_metrics)
