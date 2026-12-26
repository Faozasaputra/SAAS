"""Menerjemahkan tabel automation_jobs menjadi jadwal APScheduler.

Dibaca ulang berkala, sehingga perubahan jadwal dari halaman web berlaku tanpa restart.
"""
import logging
from datetime import datetime

from apscheduler.schedulers.blocking import BlockingScheduler
from apscheduler.triggers.cron import CronTrigger
from apscheduler.triggers.interval import IntervalTrigger

from application.extensions import db
from application.models import AutomationJob
from application.utils.clock import TIMEZONE

from . import runner

logger = logging.getLogger("saas.worker")
PREFIX = "job:"


def create_scheduler():
    return BlockingScheduler(timezone=TIMEZONE, job_defaults={"coalesce": True, "max_instances": 1, "misfire_grace_time": 300})


def trigger_for(job):
    if job.schedule_type == "daily":
        hour, minute = job.run_time.split(":")
        return CronTrigger(hour=int(hour), minute=int(minute), timezone=TIMEZONE)
    # Titik awal tetap membuat interval 15 menit selalu jatuh pada :00, :15, :30, dan :45.
    return IntervalTrigger(minutes=job.interval_minutes, start_date=datetime(2024, 1, 1, tzinfo=TIMEZONE), timezone=TIMEZONE)


class ScheduleSync:
    def __init__(self, app, scheduler):
        self.app, self.scheduler, self.signatures = app, scheduler, {}

    def __call__(self):
        with self.app.app_context():
            wanted = {}
            for job in db.session.scalars(db.select(AutomationJob)):
                if job.is_enabled:
                    wanted[job.code] = (job.schedule_type, job.run_time, job.interval_minutes)
                    if self.signatures.get(job.code) != wanted[job.code]:
                        self.scheduler.add_job(runner.fire, trigger_for(job), args=(self.app, job.code),
                                               id=PREFIX + job.code, replace_existing=True)
                        logger.info("Jadwal %s: %s", job.code, job.run_time or f"setiap {job.interval_minutes} menit")
                scheduled = self.scheduler.get_job(PREFIX + job.code) if job.is_enabled else None
                next_run = getattr(scheduled, "next_run_time", None)
                next_run = next_run.astimezone(TIMEZONE).replace(tzinfo=None, microsecond=0) if next_run else None
                if job.next_run_at != next_run:
                    db.session.execute(db.update(AutomationJob).where(AutomationJob.id == job.id).values(next_run_at=next_run))
            for code in set(self.signatures) - set(wanted):
                self.scheduler.remove_job(PREFIX + code)
                logger.info("Jadwal %s dihentikan", code)
            self.signatures = wanted
            db.session.commit()
