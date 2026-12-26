from ..extensions import db
from ..utils.clock import now
from .base import Timestamps, fk, one_of

IMPORT_KINDS = ("mahasiswa", "nilai", "presensi")
LOG_CATEGORIES = ("login", "crud", "import", "export", "automation", "error")


class Import(Timestamps, db.Model):
    __tablename__ = "imports"
    __table_args__ = (one_of("status", ("validated", "committed", "rejected"), "status"),
                      one_of("kind", IMPORT_KINDS, "kind"), one_of("source", ("web", "folder"), "source"))
    id = db.Column(db.Integer, primary_key=True)
    user_id = fk("users.id", nullable=True, ondelete="SET NULL")
    kind = db.Column(db.String(10), nullable=False, default="mahasiswa", server_default="mahasiswa", index=True)
    source = db.Column(db.String(10), nullable=False, default="web", server_default="web")
    class_id = fk("classes.id", nullable=True, ondelete="SET NULL")
    report = db.Column(db.String(160))
    filename = db.Column(db.String(160), nullable=False)
    status = db.Column(db.String(12), nullable=False)
    total_rows = db.Column(db.Integer, nullable=False, default=0)
    valid_rows = db.Column(db.Integer, nullable=False, default=0)
    rows = db.Column(db.JSON)
    errors = db.Column(db.JSON)

    klass = db.relationship("Class")
    user = db.relationship("User")


class ActivityLog(db.Model):
    __tablename__ = "activity_logs"
    __table_args__ = (
        one_of("category", LOG_CATEGORIES, "category"),
        db.Index("ix_activity_logs_category_created", "category", "created_at"),
    )
    id = db.Column(db.Integer, primary_key=True)
    user_id = fk("users.id", nullable=True, ondelete="SET NULL")
    actor = db.Column(db.String(80), nullable=False)
    category = db.Column(db.String(12), nullable=False)
    action = db.Column(db.String(40), nullable=False)
    description = db.Column(db.String(500), nullable=False)
    ip_address = db.Column(db.String(45))
    created_at = db.Column(db.DateTime, nullable=False, default=now, index=True)


class SystemSetting(Timestamps, db.Model):
    __tablename__ = "system_settings"
    key = db.Column(db.String(60), primary_key=True)
    value = db.Column(db.String(255), nullable=False)
    updated_by = fk("users.id", nullable=True, ondelete="SET NULL")
