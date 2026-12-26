"""Aturan alert, deduplikasi, dan siklus hidup alert."""
import re
from datetime import timedelta

from flask_login import current_user
from sqlalchemy.exc import IntegrityError

from ..extensions import db
from ..models import Alert, Attendance, Class, Enrollment, Grade, Meeting, Semester
from ..utils.clock import now, today
from ..utils.errors import Conflict
from . import audit, notifications, settings

RANK = {"information": 0, "warning": 1, "critical": 2}
OLD_PERCENT = re.compile(r" \d+(,\d+)?%")  # Angka lama tidak ikut ke pesan pulih.


def raise_alert(rule, key, priority, title, message, student_id=None, class_id=None):
    """Buat alert baru atau perbarui alert terbuka dengan kunci yang sama.

    Mengembalikan "created", "escalated", "repeated", atau "suppressed".
    """
    dedup_key = f"{rule}:{key}"
    alert = db.session.scalar(db.select(Alert).where(Alert.open_key == dedup_key))
    if alert is None:
        if _suppressed(dedup_key, priority):
            return "suppressed"
        alert = Alert(rule=rule, dedup_key=dedup_key, open_key=dedup_key, priority=priority, title=title,
                      message=message, student_id=student_id, class_id=class_id)
        try:
            with db.session.begin_nested():
                db.session.add(alert)
        except IntegrityError:
            return "repeated"  # Proses lain membuat alert yang sama lebih dulu.
        notifications.for_alert(alert)
        return "created"

    escalated = RANK[priority] > RANK[alert.priority]
    alert.occurrences += 1
    alert.last_seen_at = now()
    alert.title, alert.message, alert.priority = title, message, priority
    if escalated:
        alert.status = "active"
        alert.acknowledged_at = alert.acknowledged_by = None
        db.session.flush()
        notifications.for_alert(alert)
        return "escalated"
    return "repeated"


def _suppressed(dedup_key, priority):
    """Alert yang diselesaikan manual tidak muncul lagi selama masa jeda, kecuali prioritasnya naik."""
    last = db.session.scalar(db.select(Alert).where(Alert.dedup_key == dedup_key, Alert.resolved_by.isnot(None))
                             .order_by(Alert.resolved_at.desc(), Alert.id.desc()).limit(1))
    if last is None or RANK[priority] > RANK[last.priority]:
        return False
    return last.resolved_at > now() - timedelta(hours=settings.get("system.suppress_hours"))


def clear(rule, key, message):
    """Tutup alert karena kondisinya pulih, lalu catat sebagai Recovery."""
    alert = db.session.scalar(db.select(Alert).where(Alert.open_key == f"{rule}:{key}"))
    return _recover(alert, message) if alert else False


def _recover(alert, message):
    _close(alert, message)
    recovery = Alert(rule=alert.rule, dedup_key=alert.dedup_key, priority="recovery", status="resolved",
                     title=f"Pulih: {OLD_PERCENT.sub('', alert.title)}"[:160], message=message, student_id=alert.student_id,
                     class_id=alert.class_id, resolved_at=now())
    db.session.add(recovery)
    db.session.flush()
    notifications.for_alert(recovery)
    return True


def _close(alert, note, user_id=None):
    alert.status, alert.open_key = "resolved", None
    alert.resolved_at, alert.resolved_by, alert.resolution_note = now(), user_id, note[:255]


def acknowledge(alert):
    if alert.status != "active":
        raise Conflict("Hanya alert berstatus Active yang bisa ditandai diketahui.")
    alert.status, alert.acknowledged_by, alert.acknowledged_at = "acknowledged", current_user.id, now()
    audit.record("crud", "alert_diketahui", f"Alert {alert.id}: {alert.title}")


def resolve(alert, note):
    if alert.status == "resolved":
        raise Conflict("Alert ini sudah selesai.")
    _close(alert, note or "Diselesaikan manual", current_user.id)
    audit.record("crud", "alert_selesai", f"Alert {alert.id}: {alert.title}")


def _apply(rule, found, class_ids, recovery_text):
    """Cocokkan kondisi yang ditemukan dengan alert terbuka untuk satu aturan."""
    tally = {"created": 0, "escalated": 0, "repeated": 0, "suppressed": 0, "resolved": 0}
    for key, details in found.items():
        tally[raise_alert(rule, key, **details)] += 1
    query = db.select(Alert).where(Alert.rule == rule, Alert.open_key.isnot(None))
    if class_ids is not None:
        query = query.where(Alert.class_id.in_(class_ids))
    for alert in db.session.scalars(query).all():
        if alert.dedup_key.split(":", 1)[1] not in found:
            _recover(alert, recovery_text)
            tally["resolved"] += 1
    db.session.flush()
    return tally


def _id(value):
    """Angka dengan koma desimal."""
    return f"{round(float(value), 2):g}".replace(".", ",")


def percent(value):
    """Persentase satu desimal, hanya untuk ditampilkan. Keputusan alert memakai nilai tanpa pembulatan."""
    return _id(round(value, 1))


def check_attendance(class_ids=None):
    from .attendance import recap  # Hindari import melingkar.
    found = {}
    for row in recap(class_ids=class_ids, active_only=True):
        if row["risk"]:
            found[str(row["enrollment_id"])] = {
                "priority": row["risk"], "student_id": row["student_id"], "class_id": row["class_id"],
                "title": f"Kehadiran {row['name']} {percent(row['percent'])}% di {row['class_label']}"[:160],
                "message": f"{row['name']} ({row['nim']}) hadir {row['present']} dari {row['held']} pertemuan "
                           f"{row['class_label']}. Batas minimal {_id(settings.get('attendance.threshold'))}%.",
            }
    return _apply("kehadiran", found, class_ids, "Kehadiran sudah kembali di atas batas minimal.")


def check_grades(class_ids=None):
    query = (db.select(Grade).join(Enrollment).join(Class).join(Semester)
             .where(Semester.is_active.is_(True), Grade.is_passed.is_(False)))
    if class_ids is not None:
        query = query.where(Class.id.in_(class_ids))
    found = {}
    for grade in db.session.scalars(query):
        student, klass = grade.enrollment.student, grade.enrollment.klass
        found[str(grade.enrollment_id)] = {
            "priority": "warning", "student_id": student.id, "class_id": klass.id,
            "title": f"{student.name} gagal di {klass.label}",
            "message": f"Nilai akhir {student.name} ({student.nim}) adalah {_id(grade.final_score)} dengan huruf {grade.letter}.",
        }
    return _apply("nilai", found, class_ids, "Nilai akhir sudah memenuhi syarat lulus.")


def check_missing_attendance():
    """Pertemuan yang tanggalnya lewat tetapi presensinya belum diisi."""
    query = (db.select(Meeting).join(Class).join(Semester)
             .where(Semester.is_active.is_(True), Meeting.status == "terjadwal", Meeting.date < today(),
                    ~db.exists().where(Attendance.meeting_id == Meeting.id)))
    found = {str(meeting.id): {
        "priority": "information", "class_id": meeting.class_id,
        "title": f"Presensi {meeting.klass.label} belum diisi",
        "message": f"Pertemuan {meeting.number} tanggal {meeting.date:%d-%m-%Y} belum memiliki presensi.",
    } for meeting in db.session.scalars(query)}
    return _apply("presensi_kosong", found, None, "Presensi pertemuan sudah diisi atau jadwalnya diperbarui.")


def check_all():
    results = (check_attendance(), check_grades(), check_missing_attendance())
    return {name: sum(result[name] for result in results) for name in results[0]}
