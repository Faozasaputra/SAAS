"""Perhitungan kehadiran. Semua halaman, alert, laporan, dan grafik memakai fungsi di berkas ini."""
from flask import has_request_context
from flask_login import current_user

from ..extensions import db
from ..models import Attendance, Enrollment
from ..repositories import summary
from ..utils.clock import now, today
from ..utils.errors import AppError, ValidationError
from . import alerts, audit, settings


def percentage(present, held):
    """Jumlah hadir dibagi pertemuan yang sudah berlangsung, tanpa pembulatan. None bila belum ada pertemuan."""
    return present * 100 / held if held else None


def _below(present, held, limit):
    """Bandingkan dengan perkalian bilangan bulat dan Decimal agar tepat 75% tidak pernah dianggap melanggar."""
    return present * 100 < limit * held


def risk_level(present, held):
    if not held or held < settings.get("attendance.min_meetings"):
        return None
    if _below(present, held, settings.get("attendance.critical")):
        return "critical"
    return "warning" if _below(present, held, settings.get("attendance.threshold")) else None


def zone(present, held):
    """Warna indikator: aman (hijau), mendekati (kuning), kurang (merah)."""
    if not held:
        return None
    threshold = settings.get("attendance.threshold")
    if _below(present, held, threshold):
        return "kurang"
    return "mendekati" if _below(present, held, min(100, threshold + settings.get("attendance.near_margin"))) else "aman"


def counted_status():
    return ["hadir"] + (["izin", "sakit"] if settings.get("attendance.count_excused") else [])


def recap(**filters):
    rows = []
    for enrollment, held, present, izin, sakit, alpa in summary.attendance_rows(counted_status(), **filters):
        rows.append({
            "enrollment_id": enrollment.id, "student_id": enrollment.student_id, "class_id": enrollment.class_id,
            "nim": enrollment.student.nim, "name": enrollment.student.name, "entry_year": enrollment.student.entry_year,
            "user": enrollment.student.user, "class_label": enrollment.klass.label,
            "class_short": f"{enrollment.klass.course.code} {enrollment.klass.code}",
            "held": held, "present": present, "izin": izin, "sakit": sakit, "alpa": alpa,
            "percent": percentage(present, held), "risk": risk_level(present, held), "zone": zone(present, held),
        })
    return rows


def save_meeting(meeting, items, check=True):
    """Simpan presensi satu pertemuan. Pemanggil yang menyimpan banyak pertemuan memeriksa alert sekali di akhir."""
    if meeting.status == "batal":
        raise AppError("Pertemuan ini dibatalkan. Ubah statusnya sebelum mengisi presensi.")
    if meeting.date > today():
        raise AppError("Presensi belum bisa diisi karena tanggal pertemuan belum tiba.")
    members = set(db.session.scalars(db.select(Enrollment.id).where(Enrollment.class_id == meeting.class_id)))
    existing = {row.enrollment_id: row for row in meeting.attendance}
    user_id = current_user.id if has_request_context() else None
    for item in items:
        if item["enrollment_id"] not in members:
            raise ValidationError({"items": f"Peserta {item['enrollment_id']} bukan anggota kelas ini."})
        row = existing.get(item["enrollment_id"])
        if row is None:
            row = existing[item["enrollment_id"]] = Attendance(meeting_id=meeting.id, enrollment_id=item["enrollment_id"])
            db.session.add(row)
        arrived = item.get("arrived_at")
        if item["status"] != "hadir":
            arrived = None
        elif arrived is None and row.status != "hadir" and meeting.date == today():
            arrived = now().time()  # Dicatat pada hari pertemuan, jadi waktunya memang diketahui.
        elif arrived is None and "arrived_at" not in item:
            arrived = row.arrived_at
        row.status, row.note, row.arrived_at, row.recorded_by = item["status"], item["note"], arrived, user_id
    meeting.status = "berlangsung"
    db.session.flush()
    audit.record("crud", "simpan_presensi", f"Presensi {meeting.klass.label} pertemuan {meeting.number} disimpan")
    return alerts.check_attendance(class_ids=[meeting.class_id]) if check else None
