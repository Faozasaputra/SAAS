import shutil
import time
from datetime import timedelta

from application.config import BASE_DIR
from application.extensions import db
from application.models import Notification
from application.services import alerts, backup as backups, mailer, notifications, settings
from application.utils.clock import now


def email_dispatch():
    if not settings.get("notify.email_enabled"):
        return "Dilewati karena notifikasi email dimatikan"
    if not mailer.is_configured():
        return f"Dilewati karena SMTP belum diatur, {len(notifications.due_emails())} email menunggu"
    tally = notifications.dispatch_emails()
    failed = db.session.scalar(db.select(db.func.count(Notification.id)).where(
        Notification.channel == "email", Notification.status == "failed", Notification.updated_at > now() - timedelta(hours=24)))
    if failed:
        alerts.raise_alert("email", "gagal", "warning", "Ada email yang gagal terkirim",
                           f"{failed} email gagal dalam 24 jam terakhir. Buka halaman Notifikasi untuk mengirim ulang.")
    else:
        alerts.clear("email", "gagal", "Tidak ada email gagal dalam 24 jam terakhir.")
    return f"{tally['sent']} terkirim, {tally['retrying']} dicoba lagi, {tally['failed']} gagal"


def health_check():
    started = time.perf_counter()
    db.session.execute(db.text("SELECT 1"))
    latency = (time.perf_counter() - started) * 1000
    free = shutil.disk_usage(BASE_DIR).free / 1024 ** 3
    minimum = float(settings.get("system.disk_min_gb"))
    if free < minimum:
        alerts.raise_alert("sistem", "disk", "critical", "Ruang disk hampir habis",
                           f"Sisa ruang disk {free:.1f} GB. Batas minimal {minimum:g} GB.")
    else:
        alerts.clear("sistem", "disk", "Ruang disk kembali cukup.")

    smtp = "belum diatur"
    if mailer.is_configured():
        try:
            mailer.check()
            smtp = "terhubung"
            alerts.clear("email", "smtp", "Server email kembali terhubung.")
        except mailer.MailError as error:
            smtp = "tidak terhubung"
            alerts.raise_alert("email", "smtp", "warning", "Server email tidak terhubung", str(error))
    return f"Database {latency:.0f} ms, disk {free:.1f} GB, SMTP {smtp}"


def backup():
    path, rows, removed = backups.create()
    return f"{path.name} berisi {rows} baris, {removed} backup lama dihapus"
