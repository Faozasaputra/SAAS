"""Daftar job. Setiap job mengembalikan ringkasan hasil dan melempar exception bila gagal.

Hasil None berarti tidak ada yang perlu dikerjakan, sehingga tidak ditulis ke log aktivitas."""
from .academic import alert_check, assignment_reminder, attendance_check
from .files import file_import
from .reporting import daily_report
from .system import backup, email_dispatch, health_check

JOBS = {
    "attendance_check": attendance_check,
    "alert_check": alert_check,
    "file_import": file_import,
    "assignment_reminder": assignment_reminder,
    "email_dispatch": email_dispatch,
    "daily_report": daily_report,
    "health_check": health_check,
    "backup": backup,
}
