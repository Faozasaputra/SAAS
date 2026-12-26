from datetime import timedelta

from sqlalchemy import or_, update

from ..extensions import db
from ..models import Class, Notification, NotificationLog, Student, User
from ..utils.clock import now
from ..utils.errors import Conflict
from . import audit, mailer, settings

CLAIM_MINUTES = 5
CATEGORY = {"kehadiran": "kehadiran", "presensi_kosong": "kehadiran", "nilai": "nilai"}


def for_alert(alert):
    """Kirim ke pihak terkait: mahasiswa dan dosen kelas, atau administrator untuk alert sistem."""
    users, addresses, source = {}, set(), "Sistem"
    if alert.student_id:
        student = db.session.get(Student, alert.student_id)
        if student.user:
            users[student.user.id] = student.user
        if student.email:
            addresses.add(student.email)
    if alert.class_id:
        klass = db.session.get(Class, alert.class_id)
        lecturer, source = klass.lecturer, klass.label
        if lecturer.user:
            users[lecturer.user.id] = lecturer.user
        if lecturer.email and alert.priority == "critical":
            addresses.add(lecturer.email)
    if not alert.class_id and not alert.student_id:
        for admin in db.session.scalars(db.select(User).where(User.role == "admin", User.is_enabled.is_(True))):
            users[admin.id] = admin
            # Kegagalan email tidak dikabarkan lewat email.
            if admin.email and alert.priority == "critical" and alert.rule != "email":
                addresses.add(admin.email)

    for user in users.values():
        in_app(user, alert.title, alert.message, alert.priority, f"/alert?id={alert.id}", alert.id,
               CATEGORY.get(alert.rule, "sistem"), source)
    if settings.get("notify.email_enabled") and alert.priority in ("critical", "warning"):
        for address in addresses:
            db.session.add(Notification(alert_id=alert.id, channel="email", recipient=address, source=source[:120],
                                        category=CATEGORY.get(alert.rule, "sistem"),
                                        priority=alert.priority, title=alert.title, body=alert.message))
    db.session.flush()


def in_app(user, title, body, priority="information", link=None, alert_id=None, category="sistem", source="Sistem", dedup_key=None):
    """Kembalikan False bila notifikasi dengan dedup_key yang sama sudah ada."""
    if dedup_key and db.session.scalar(db.select(Notification.id).where(Notification.dedup_key == dedup_key)):
        return False
    db.session.add(Notification(user_id=user.id, channel="in_app", priority=priority, title=title[:160], body=body, link=link, alert_id=alert_id,
                                category=category, source=source[:120], dedup_key=dedup_key, status="sent", sent_at=now(), attempts=1))
    return True


def retry_delay(attempt):
    """Jeda berlipat dua: 5, 10, 20, 40 menit dengan pengaturan awal."""
    return timedelta(minutes=settings.get("notify.retry_minutes") * 2 ** (attempt - 1))


def due_emails(limit=100):
    moment = now()
    return db.session.scalars(
        db.select(Notification.id).where(
            Notification.channel == "email", Notification.status.in_(("pending", "retrying")),
            or_(Notification.next_attempt_at.is_(None), Notification.next_attempt_at <= moment),
            or_(Notification.claimed_until.is_(None), Notification.claimed_until < moment))
        .order_by(Notification.id).limit(limit)).all()


def _claim(notification_id):
    """Klaim atomik. Hanya satu proses yang mendapat baris ini."""
    moment = now()
    result = db.session.execute(update(Notification).where(
        Notification.id == notification_id, Notification.status.in_(("pending", "retrying")),
        or_(Notification.claimed_until.is_(None), Notification.claimed_until < moment),
    ).values(claimed_until=moment + timedelta(minutes=CLAIM_MINUTES)).execution_options(synchronize_session=False))
    db.session.commit()
    return result.rowcount == 1


def dispatch_emails(send=None):
    """Kirim email yang jatuh tempo. Setiap percobaan dicatat."""
    send = send or mailer.send
    tally = {"sent": 0, "retrying": 0, "failed": 0}
    maximum = settings.get("notify.max_attempts")
    for notification_id in due_emails():
        if not _claim(notification_id):
            continue
        item = db.session.get(Notification, notification_id, populate_existing=True)
        item.attempts += 1
        error = None
        try:
            send(item.recipient, item.title, item.body)
        except mailer.MailError as failure:
            error = str(failure)[:255]
        if error is None:
            item.status, item.sent_at, item.next_attempt_at, item.last_error = "sent", now(), None, None
        elif item.attempts >= maximum:
            item.status, item.next_attempt_at, item.last_error = "failed", None, error
        else:
            item.status, item.next_attempt_at, item.last_error = "retrying", now() + retry_delay(item.attempts), error
        item.claimed_until = None
        db.session.add(NotificationLog(notification_id=item.id, attempt=item.attempts, status=item.status, error=error))
        tally[item.status] += 1
        db.session.commit()
    return tally


def requeue(item):
    if item.channel != "email" or item.status not in ("failed", "retrying"):
        raise Conflict("Hanya email berstatus Failed atau Retrying yang bisa dikirim ulang.")
    item.status, item.attempts, item.next_attempt_at, item.claimed_until = "pending", 0, None, None
    audit.record("crud", "kirim_ulang_email", f"Email {item.id} untuk {item.recipient} masuk antrean")
