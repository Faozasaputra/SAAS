from ..extensions import db
from ..utils.clock import now
from .base import Timestamps, fk, one_of

RUN_STATUS = ("queued", "running", "success", "failed")
TRIGGERS = ("schedule", "manual", "retry", "catchup")


class AutomationJob(Timestamps, db.Model):
    __tablename__ = "automation_jobs"
    __table_args__ = (
        one_of("schedule_type", ("daily", "interval"), "schedule_type"),
        db.CheckConstraint(
            "(schedule_type = 'daily' AND run_time IS NOT NULL) OR "
            "(schedule_type = 'interval' AND interval_minutes IS NOT NULL)", name="schedule"),
    )
    id = db.Column(db.Integer, primary_key=True)
    code = db.Column(db.String(40), nullable=False, unique=True)
    name = db.Column(db.String(80), nullable=False)
    description = db.Column(db.String(255), nullable=False)
    schedule_type = db.Column(db.String(10), nullable=False)
    run_time = db.Column(db.String(5))
    interval_minutes = db.Column(db.SmallInteger)
    is_enabled = db.Column(db.Boolean, nullable=False, default=True)
    max_retries = db.Column(db.SmallInteger, nullable=False, default=2)
    retry_delay_seconds = db.Column(db.Integer, nullable=False, default=60)
    next_run_at = db.Column(db.DateTime)

    logs = db.relationship("AutomationLog", back_populates="job", passive_deletes="all")


class AutomationLog(db.Model):
    __tablename__ = "automation_logs"
    __table_args__ = (
        one_of("status", RUN_STATUS, "status"),
        one_of("trigger_type", TRIGGERS, "trigger_type"),
        db.Index("ix_automation_logs_job_created", "job_id", "created_at"),
        db.Index("ix_automation_logs_status", "status", "not_before"),
    )
    id = db.Column(db.Integer, primary_key=True)
    job_id = fk("automation_jobs.id", ondelete="CASCADE")
    # Kunci unik per jadwal. Database menolak eksekusi kedua untuk jadwal yang sama.
    run_key = db.Column(db.String(80), nullable=False, unique=True)
    trigger_type = db.Column(db.String(10), nullable=False)
    attempt = db.Column(db.SmallInteger, nullable=False, default=1)
    status = db.Column(db.String(10), nullable=False)
    not_before = db.Column(db.DateTime, nullable=False, default=now)
    created_at = db.Column(db.DateTime, nullable=False, default=now)
    started_at = db.Column(db.DateTime)
    finished_at = db.Column(db.DateTime)
    duration_ms = db.Column(db.Integer)
    summary = db.Column(db.String(500))
    error = db.Column(db.String(1000))
    requested_by = fk("users.id", nullable=True, ondelete="SET NULL")

    job = db.relationship("AutomationJob", back_populates="logs")
    requester = db.relationship("User")


class WorkerHeartbeat(db.Model):
    __tablename__ = "worker_heartbeats"
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(40), nullable=False, unique=True)
    host = db.Column(db.String(80), nullable=False)
    pid = db.Column(db.Integer, nullable=False)
    started_at = db.Column(db.DateTime, nullable=False)
    last_beat_at = db.Column(db.DateTime, nullable=False)
