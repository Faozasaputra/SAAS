"""Proses worker. Jalankan dengan: python -m automation.worker

Hanya satu worker yang bisa aktif. Kuncinya memakai GET_LOCK milik MySQL, yang lepas
otomatis ketika proses mati. Aman dipanggil berulang oleh Windows Task Scheduler.
"""
import logging
import os
import platform
import sys
from logging.handlers import RotatingFileHandler

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from application import create_app
from application.extensions import db
from application.models import WorkerHeartbeat
from application.utils.clock import now

from . import runner
from .scheduler import ScheduleSync, create_scheduler

logger = logging.getLogger("saas.worker")
HEARTBEAT_SECONDS, QUEUE_SECONDS, SYNC_SECONDS = 15, 5, 10


class SingleInstance:
    def __init__(self, app):
        with app.app_context():
            self.connection = db.engine.connect().execution_options(isolation_level="AUTOCOMMIT")
            self.name = f"saas_worker:{db.engine.url.database}"

    def acquire(self):
        return self.connection.execute(text("SELECT GET_LOCK(:name, 0)"), {"name": self.name}).scalar() == 1

    def held(self):
        try:
            return self.connection.execute(text("SELECT IS_USED_LOCK(:name) = CONNECTION_ID()"), {"name": self.name}).scalar() == 1
        except SQLAlchemyError:
            return False

    def release(self):
        try:
            self.connection.execute(text("SELECT RELEASE_LOCK(:name)"), {"name": self.name})
        except SQLAlchemyError:
            pass
        self.connection.close()


def beat(app, started_at=None):
    with app.app_context():
        row = db.session.scalar(db.select(WorkerHeartbeat).where(WorkerHeartbeat.name == "worker"))
        if row is None:
            row = WorkerHeartbeat(name="worker", started_at=started_at or now())
            db.session.add(row)
        if started_at:
            row.started_at = started_at
        row.host, row.pid, row.last_beat_at = platform.node()[:80], os.getpid(), now()
        db.session.commit()


def configure_logging(folder):
    folder.mkdir(exist_ok=True)
    formatter = logging.Formatter("%(asctime)s %(levelname)s %(message)s")
    handlers = [RotatingFileHandler(folder / "worker.log", maxBytes=2_000_000, backupCount=5, encoding="utf-8")]
    if sys.stdout is not None:  # pythonw.exe tidak punya konsol.
        handlers.append(logging.StreamHandler(sys.stdout))
    logger.setLevel(logging.INFO)
    logger.propagate = False
    for handler in handlers:
        handler.setFormatter(formatter)
        logger.addHandler(handler)


def main():
    app = create_app()
    configure_logging(app.config["LOG_DIR"])
    try:
        lock = SingleInstance(app)
    except SQLAlchemyError as error:
        logger.error("Database tidak terhubung. %s", getattr(error, "orig", error))
        return 1
    if not lock.acquire():
        logger.info("Worker lain sudah aktif. Proses ini selesai.")
        lock.connection.close()
        return 0

    scheduler = create_scheduler()
    sync = ScheduleSync(app, scheduler)
    lost = []

    def heartbeat():
        if not lock.held():
            logger.error("Kunci worker hilang. Worker berhenti agar tidak ada job ganda.")
            lost.append(True)
            scheduler.shutdown(wait=False)
            return
        beat(app)

    try:
        interrupted, caught = runner.recover(app)
        beat(app, started_at=now())
        logger.info("Worker aktif. PID %s. Eksekusi terputus: %s. Jadwal susulan: %s", os.getpid(), interrupted, ", ".join(caught) or "tidak ada")
        scheduler.add_job(sync, "interval", seconds=SYNC_SECONDS, id="internal:sync", next_run_time=now().replace(tzinfo=scheduler.timezone))
        scheduler.add_job(heartbeat, "interval", seconds=HEARTBEAT_SECONDS, id="internal:heartbeat")
        scheduler.add_job(runner.drain, "interval", seconds=QUEUE_SECONDS, args=(app,), id="internal:queue")
        scheduler.start()
    except (KeyboardInterrupt, SystemExit):
        logger.info("Worker dihentikan.")
    finally:
        lock.release()
    return 1 if lost else 0


if __name__ == "__main__":
    sys.exit(main())
