"""Sisi web untuk otomatisasi: jadwal, antrean manual, dan status worker.

Web tidak menjalankan job. Web hanya menulis baris queued yang diambil worker.
"""
import uuid
from datetime import timedelta

from ..extensions import db
from ..models import AutomationJob, AutomationLog, WorkerHeartbeat
from ..utils.clock import now
from ..utils.errors import Conflict, ValidationError
from . import audit

ONLINE_SECONDS = 60

# kode: (nama, keterangan, jenis jadwal, nilai jadwal awal)
DEFAULT_JOBS = {
    "attendance_check": ("Cek kehadiran", "Menghitung kehadiran dan membuat alert di bawah batas minimal.", "daily", "08:00"),
    "alert_check": ("Cek alert", "Memeriksa kehadiran, nilai, dan presensi yang belum diisi.", "interval", 15),
    "file_import": ("Proses berkas nilai dan presensi", "Membaca berkas di folder masuk, menghitung nilai akhir, dan membuat laporan.", "interval", 1),
    "assignment_reminder": ("Pengingat tugas", "Mengingatkan mahasiswa yang belum mengumpulkan tugas dalam 24 jam terakhir sebelum batas waktu.", "daily", "07:00"),
    "email_dispatch": ("Kirim email", "Mengirim email baru dan mencoba ulang email yang gagal.", "interval", 5),
    "daily_report": ("Laporan harian", "Membuat ringkasan PDF dan mengabari administrator.", "daily", "17:00"),
    "health_check": ("Cek kesehatan sistem", "Memeriksa database, ruang disk, dan server email.", "interval", 5),
    "backup": ("Backup database", "Menyimpan salinan database dan memeriksa checksum.", "daily", "23:00"),
}


def worker_status():
    beat = db.session.scalar(db.select(WorkerHeartbeat).where(WorkerHeartbeat.name == "worker"))
    if beat is None:
        return {"online": False, "last_beat_at": None, "host": None, "started_at": None}
    online = beat.last_beat_at > now() - timedelta(seconds=ONLINE_SECONDS)
    return {"online": online, "last_beat_at": beat.last_beat_at.isoformat(), "host": beat.host,
            "started_at": beat.started_at.isoformat()}


def queue(job, user_id):
    waiting = db.session.scalar(db.select(AutomationLog.id).where(
        AutomationLog.job_id == job.id, AutomationLog.status.in_(("queued", "running")),
        AutomationLog.trigger_type == "manual"))
    if waiting:
        raise Conflict("Permintaan sebelumnya untuk job ini belum selesai.")
    log = AutomationLog(job_id=job.id, run_key=f"{job.code}@manual-{uuid.uuid4().hex[:12]}", trigger_type="manual",
                        status="queued", requested_by=user_id)
    db.session.add(log)
    db.session.flush()
    audit.record("automation", "jalankan_job", f"{job.name} diminta berjalan manual")
    return log


def update_job(job, data):
    if job.schedule_type == "daily" and not data["run_time"]:
        raise ValidationError({"run_time": "Wajib diisi."})
    if job.schedule_type == "interval" and not data["interval_minutes"]:
        raise ValidationError({"interval_minutes": "Wajib diisi."})
    fields = ["is_enabled", "max_retries", "retry_delay_seconds",
              "run_time" if job.schedule_type == "daily" else "interval_minutes"]
    for name in fields:
        setattr(job, name, data[name])
    audit.record("automation", "ubah_jadwal", f"Jadwal {job.name} diperbarui")
