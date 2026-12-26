"""Pengaturan sistem bertipe, dengan nilai awal di kode dan nilai aktif di database."""
from flask import g

from ..extensions import db
from ..models import GradeScale, SystemSetting
from ..utils.errors import ValidationError
from ..utils.validation import Bool, Choice, Dec, Int, Str
from . import audit

# kunci: (grup, label, nilai awal, validator)
DEFINITIONS = {
    "app.name": ("aplikasi", "Nama aplikasi", "Smart Academic Automation System", Str(required=True, max=80)),
    "app.institution": ("aplikasi", "Nama institusi", "Institusi Anda", Str(required=True, max=120)),
    "grade.weight_assignment": ("nilai", "Bobot tugas kelas baru (%)", "20", Dec(required=True, min=0, max=100)),
    "grade.weight_midterm": ("nilai", "Bobot UTS kelas baru (%)", "40", Dec(required=True, min=0, max=100)),
    "grade.weight_final": ("nilai", "Bobot UAS kelas baru (%)", "40", Dec(required=True, min=0, max=100)),
    "attendance.threshold": ("presensi", "Batas peringatan kehadiran (%)", "75", Dec(required=True, min=1, max=100)),
    "attendance.critical": ("presensi", "Batas kritis kehadiran (%)", "50", Dec(required=True, min=0, max=100)),
    "attendance.near_margin": ("presensi", "Jarak indikator kuning di atas batas (%)", "5", Dec(required=True, min=0, max=25)),
    "attendance.min_meetings": ("presensi", "Pertemuan minimal sebelum peringatan", "1", Int(required=True, min=1, max=16)),
    "attendance.count_excused": ("presensi", "Hitung izin dan sakit sebagai hadir", "false", Bool(required=True)),
    "notify.email_enabled": ("notifikasi", "Kirim notifikasi email", "true", Bool(required=True)),
    "notify.max_attempts": ("notifikasi", "Percobaan kirim email maksimal", "5", Int(required=True, min=1, max=10)),
    "notify.retry_minutes": ("notifikasi", "Jeda percobaan ulang pertama (menit)", "5", Int(required=True, min=1, max=120)),
    "notify.poll_seconds": ("notifikasi", "Interval cek notifikasi di browser (detik)", "30", Int(required=True, min=10, max=300)),
    "notify.alarm_priority": ("notifikasi", "Prioritas minimal alarm browser", "warning",
                              Choice(("critical", "warning", "information"), required=True)),
    "system.suppress_hours": ("sistem", "Jeda alert setelah diselesaikan manual (jam)", "24", Int(required=True, min=0, max=720)),
    "system.backup_keep": ("sistem", "Jumlah backup yang disimpan", "14", Int(required=True, min=1, max=365)),
    "system.disk_min_gb": ("sistem", "Ruang disk minimal (GB)", "1", Dec(required=True, min=0, max=1000)),
}

DEFAULT_SCALE = (("A", 85, True), ("B", 70, True), ("C", 56, True), ("D", 45, False), ("E", 0, False))


def all_values():
    if "saas_settings" not in g:
        stored = {row.key: row.value for row in db.session.scalars(db.select(SystemSetting))}
        g.saas_settings = {key: field.parse(stored.get(key, default))
                           for key, (_, _, default, field) in DEFINITIONS.items()}
    return g.saas_settings


def get(key):
    return all_values()[key]


def describe():
    values = all_values()
    return [{"key": key, "group": group, "label": label, "value": _plain(values[key]),
             "type": type(field).__name__.lower(), "options": list(getattr(field, "options", ()))}
            for key, (group, label, _, field) in DEFINITIONS.items()]


def update(changes, user_id=None):
    current, errors, clean = dict(all_values()), {}, {}
    for key, value in changes.items():
        if key not in DEFINITIONS:
            errors[key] = "Pengaturan tidak dikenal."
            continue
        try:
            if value is None or str(value).strip() == "":
                raise ValueError("Wajib diisi.")
            clean[key] = DEFINITIONS[key][3].parse(value)
        except ValueError as error:
            errors[key] = str(error)
    if errors:
        raise ValidationError(errors)
    current.update(clean)
    weights = ("grade.weight_assignment", "grade.weight_midterm", "grade.weight_final")
    if sum(current[key] for key in weights) != 100:
        raise ValidationError({key: "Total bobot tugas, UTS, dan UAS harus 100%." for key in weights})
    if current["attendance.critical"] > current["attendance.threshold"]:
        raise ValidationError({"attendance.critical": "Batas kritis tidak boleh di atas batas peringatan."})

    before = all_values()
    changed = {key: value for key, value in clean.items() if value != before[key]}
    for key, value in changed.items():
        db.session.merge(SystemSetting(key=key, value=_plain(value), updated_by=user_id))
        audit.record("crud", "ubah_pengaturan", f"{key}: {_plain(before[key])} menjadi {_plain(value)}")
    db.session.flush()
    g.pop("saas_settings", None)
    return changed


def scales():
    return db.session.scalars(db.select(GradeScale).order_by(GradeScale.min_score.desc())).all()


def replace_scales(items):
    letters = [item["letter"].upper() for item in items]
    scores = [item["min_score"] for item in items]
    if not items or len(set(letters)) != len(letters) or len(set(scores)) != len(scores):
        raise ValidationError({"items": "Huruf dan nilai minimal harus unik dan tidak boleh kosong."})
    if min(scores) != 0:
        raise ValidationError({"items": "Kategori terendah harus memiliki nilai minimal 0."})
    db.session.execute(db.delete(GradeScale))
    db.session.add_all(GradeScale(letter=letter, min_score=item["min_score"], is_passing=item["is_passing"])
                       for letter, item in zip(letters, items))
    db.session.flush()
    audit.record("crud", "ubah_kategori_nilai", "Kategori nilai diperbarui: " + ", ".join(
        f"{letter} mulai {score}" for letter, score in zip(letters, scores)))


def _plain(value):
    if isinstance(value, bool):
        return "true" if value else "false"
    text = str(value)
    return text.rstrip("0").rstrip(".") if "." in text and text.replace(".", "").isdigit() else text
