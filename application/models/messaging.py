from ..extensions import db
from ..utils.clock import now
from .base import Timestamps, fk, one_of

PRIORITIES = ("critical", "warning", "information", "recovery")
ALERT_STATUS = ("active", "acknowledged", "resolved")
CHANNELS = ("in_app", "email")
CATEGORIES = ("kehadiran", "nilai", "tugas", "sistem")
DELIVERY_STATUS = ("pending", "sent", "failed", "retrying")


class Alert(Timestamps, db.Model):
    __tablename__ = "alerts"
    __table_args__ = (
        one_of("priority", PRIORITIES, "priority"),
        one_of("status", ALERT_STATUS, "status"),
        db.Index("ix_alerts_status_priority", "status", "priority"),
    )
    id = db.Column(db.Integer, primary_key=True)
    rule = db.Column(db.String(40), nullable=False, index=True)
    dedup_key = db.Column(db.String(120), nullable=False, index=True)
    # Sama dengan dedup_key selama alert terbuka, NULL setelah selesai.
    # Unique constraint membuat database menolak alert terbuka yang ganda.
    open_key = db.Column(db.String(120), unique=True)
    priority = db.Column(db.String(20), nullable=False)
    status = db.Column(db.String(20), nullable=False, default="active")
    title = db.Column(db.String(160), nullable=False)
    message = db.Column(db.String(500), nullable=False)
    student_id = fk("students.id", nullable=True, ondelete="CASCADE", index=True)
    class_id = fk("classes.id", nullable=True, ondelete="CASCADE", index=True)
    occurrences = db.Column(db.Integer, nullable=False, default=1)
    last_seen_at = db.Column(db.DateTime, nullable=False, default=now)
    acknowledged_by = fk("users.id", nullable=True, ondelete="SET NULL")
    acknowledged_at = db.Column(db.DateTime)
    resolved_by = fk("users.id", nullable=True, ondelete="SET NULL")
    resolved_at = db.Column(db.DateTime)
    resolution_note = db.Column(db.String(255))

    student = db.relationship("Student")
    klass = db.relationship("Class")
    acknowledger = db.relationship("User", foreign_keys=[acknowledged_by])
    resolver = db.relationship("User", foreign_keys=[resolved_by])


class Notification(Timestamps, db.Model):
    __tablename__ = "notifications"
    __table_args__ = (
        one_of("channel", CHANNELS, "channel"),
        one_of("status", DELIVERY_STATUS, "status"),
        one_of("category", CATEGORIES, "category"),
        db.Index("ix_notifications_inbox", "user_id", "channel", "read_at"),
        db.Index("ix_notifications_queue", "channel", "status", "next_attempt_at"),
    )
    id = db.Column(db.Integer, primary_key=True)
    alert_id = fk("alerts.id", nullable=True, ondelete="CASCADE", index=True)
    user_id = fk("users.id", nullable=True, ondelete="CASCADE")
    channel = db.Column(db.String(10), nullable=False)
    recipient = db.Column(db.String(120))
    priority = db.Column(db.String(20), nullable=False, default="information")
    title = db.Column(db.String(160), nullable=False)
    body = db.Column(db.String(1000), nullable=False)
    link = db.Column(db.String(160))
    category = db.Column(db.String(12), nullable=False, default="sistem", server_default="sistem")
    source = db.Column(db.String(120))
    # Mencegah pengingat yang sama terkirim dua kali. NULL untuk notifikasi biasa.
    dedup_key = db.Column(db.String(120), unique=True)
    status = db.Column(db.String(10), nullable=False, default="pending")
    attempts = db.Column(db.SmallInteger, nullable=False, default=0)
    next_attempt_at = db.Column(db.DateTime)
    claimed_until = db.Column(db.DateTime)
    sent_at = db.Column(db.DateTime)
    read_at = db.Column(db.DateTime)
    last_error = db.Column(db.String(255))

    user = db.relationship("User")
    logs = db.relationship("NotificationLog", order_by="NotificationLog.id", passive_deletes="all")


class NotificationLog(db.Model):
    __tablename__ = "notification_logs"
    id = db.Column(db.Integer, primary_key=True)
    notification_id = fk("notifications.id", ondelete="CASCADE", index=True)
    attempt = db.Column(db.SmallInteger, nullable=False)
    status = db.Column(db.String(10), nullable=False)
    error = db.Column(db.String(255))
    created_at = db.Column(db.DateTime, nullable=False, default=now)
