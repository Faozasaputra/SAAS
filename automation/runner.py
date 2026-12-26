"""Menjalankan satu job, mencatat hasil, dan mengatur percobaan ulang."""
import logging
import threading
import time
from datetime import timedelta

from sqlalchemy.exc import IntegrityError

from application.extensions import db
from application.models import AutomationJob, AutomationLog
from application.services import alerts, audit
from application.utils.clock import now

from .jobs import JOBS

logger = logging.getLogger("saas.worker")
IDLE = "Tidak ada yang perlu dikerjakan"
# Job berjalan bergantian agar dua job tidak mengubah alert yang sama secara bersamaan.
_serial = threading.Lock()


def enqueue(job, run_key, trigger, attempt=1, delay=0, requested_by=None):
    """Tambah eksekusi. Mengembalikan None bila run_key sudah pernah dipakai."""
    run = AutomationLog(job_id=job.id, run_key=run_key, trigger_type=trigger, attempt=attempt, status="queued",
                        not_before=now() + timedelta(seconds=delay), requested_by=requested_by)
    db.session.add(run)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return None
    return run.id


def fire(app, code):
    """Dipanggil APScheduler tepat pada jadwalnya."""
    with app.app_context():
        job = db.session.scalar(db.select(AutomationJob).where(AutomationJob.code == code))
        if job is None or not job.is_enabled:
            return None
        run_id = enqueue(job, schedule_key(job), "schedule")
        if run_id is None:
            logger.info("%s dilewati karena jadwal ini sudah dijalankan", code)
            return None
    return execute(app, run_id)


def schedule_key(job):
    moment = now()
    clock = job.run_time if job.schedule_type == "daily" else f"{moment:%H:%M}"
    return f"{job.code}@{moment:%Y-%m-%d} {clock}"


def execute(app, run_id):
    with _serial, app.app_context():
        claimed = db.session.execute(db.update(AutomationLog).where(
            AutomationLog.id == run_id, AutomationLog.status == "queued").values(status="running", started_at=now()))
        db.session.commit()
        if claimed.rowcount != 1:
            return None
        code = db.session.get(AutomationLog, run_id).job.code
        started, error, summary = time.perf_counter(), None, None
        try:
            summary = JOBS[code]()
            db.session.commit()
        except Exception as failure:  # Satu job yang gagal tidak boleh menghentikan worker.
            db.session.rollback()
            error = f"{type(failure).__name__}: {failure}"[:1000]
            logger.exception("%s gagal", code)
        _finish(run_id, summary, error, int((time.perf_counter() - started) * 1000))
        return "failed" if error else "success"


def _finish(run_id, summary, error, duration):
    run = db.session.get(AutomationLog, run_id)
    job = run.job
    idle = summary is None and not error
    run.status, run.summary, run.error = ("failed" if error else "success"), IDLE if idle else (summary or "")[:500] or None, error
    run.finished_at, run.duration_ms = now(), duration
    if not error:
        alerts.clear("job", job.code, f"{job.name} kembali berhasil.")
        logger.info("%s berhasil dalam %s ms. %s", job.code, duration, summary)
    elif run.attempt > job.max_retries:
        alerts.raise_alert("job", job.code, "critical", f"{job.name} gagal",
                           f"Gagal setelah {run.attempt} percobaan. {error}"[:500])
    if idle:
        # Job yang berjalan setiap menit tanpa pekerjaan cukup menyimpan jejak terakhirnya.
        db.session.execute(db.delete(AutomationLog).where(AutomationLog.job_id == job.id, AutomationLog.id < run.id, AutomationLog.summary == IDLE,
                                                          AutomationLog.trigger_type == "schedule"))
        db.session.commit()
        return
    audit.record("automation" if not error else "error", "job_selesai" if not error else "job_gagal",
                 f"{job.name} percobaan {run.attempt}: {summary or error}", actor="worker")
    # Simpan nilai sebelum commit karena enqueue memakai transaksi baru.
    retry = error and run.attempt <= job.max_retries
    root, attempt = run.run_key.split("#")[0], run.attempt + 1
    db.session.commit()
    if retry:
        enqueue(job, f"{root}#{attempt}", "retry", attempt, delay=job.retry_delay_seconds)


def drain(app):
    """Jalankan antrean: permintaan manual dari web, percobaan ulang, dan jadwal susulan."""
    with app.app_context():
        waiting = db.session.scalars(db.select(AutomationLog.id).where(
            AutomationLog.status == "queued", AutomationLog.not_before <= now()).order_by(AutomationLog.id)).all()
    return [execute(app, run_id) for run_id in waiting]


def recover(app):
    """Saat worker mulai: tutup eksekusi yang terputus dan susulkan jadwal harian yang terlewat."""
    with app.app_context():
        interrupted = db.session.execute(db.update(AutomationLog).where(AutomationLog.status == "running").values(
            status="failed", finished_at=now(), error="Worker berhenti sebelum job selesai.")).rowcount
        db.session.commit()
        moment, caught = now(), []
        jobs = db.session.scalars(db.select(AutomationJob).where(
            AutomationJob.is_enabled.is_(True), AutomationJob.schedule_type == "daily",
            AutomationJob.run_time <= f"{moment:%H:%M}")).all()
        for job in jobs:
            if enqueue(job, schedule_key(job), "catchup"):
                caught.append(job.code)
        return interrupted, caught
