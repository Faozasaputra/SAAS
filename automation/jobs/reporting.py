from flask import current_app

from application.extensions import db
from application.models import ActivityLog, Alert, AutomationJob, AutomationLog, Meeting, User
from application.services import attendance, exporting, notifications, settings
from application.utils.clock import now


def _count(model, *conditions):
    return db.session.scalar(db.select(db.func.count()).select_from(model).where(*conditions))


def daily_report():
    moment = now()
    midnight = moment.replace(hour=0, minute=0, second=0)
    risky = sorted((row for row in attendance.recap(active_only=True) if row["risk"]), key=lambda row: row["percent"])
    opened = db.session.scalars(db.select(Alert).where(Alert.open_key.isnot(None), Alert.priority.in_(("critical", "warning")))
                                .order_by(Alert.priority, Alert.id.desc()).limit(50)).all()
    runs = db.session.execute(
        db.select(AutomationJob.name, AutomationLog.status, db.func.count()).join(AutomationLog)
        .where(AutomationLog.created_at >= midnight, AutomationLog.status.in_(("success", "failed")))
        .group_by(AutomationJob.name, AutomationLog.status).order_by(AutomationJob.name)).all()
    summary = {
        "title": f"Laporan Harian {moment:%d-%m-%Y}", "subtitle": "Ringkasan otomatis dari worker.",
        "columns": ["Ringkasan", "Jumlah"],
        "rows": [
            ["Pertemuan hari ini", _count(Meeting, Meeting.date == moment.date())],
            ["Peserta kelas di bawah batas kehadiran", len(risky)],
            ["Alert baru hari ini", _count(Alert, Alert.created_at >= midnight, Alert.priority != "recovery")],
            ["Alert pulih hari ini", _count(Alert, Alert.created_at >= midnight, Alert.priority == "recovery")],
            ["Aktivitas tercatat hari ini", _count(ActivityLog, ActivityLog.created_at >= midnight)],
        ],
    }
    sections = [
        {"title": "Kehadiran di bawah batas", "columns": ["NIM", "Nama", "Kelas", "Hadir", "Pertemuan", "Kehadiran (%)"],
         "rows": [[r["nim"], r["name"], r["class_label"], r["present"], r["held"], round(r["percent"], 1)] for r in risky]},
        {"title": "Alert terbuka", "columns": ["Prioritas", "Judul", "Keterangan"],
         "rows": [[a.priority.title(), a.title, a.message] for a in opened]},
        {"title": "Otomatisasi hari ini", "columns": ["Job", "Status", "Jumlah"], "rows": [list(row) for row in runs]},
    ]
    folder = current_app.config["REPORT_DIR"]
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"laporan-harian-{moment:%Y%m%d}.pdf"
    path.write_bytes(exporting.to_pdf(summary, settings.get("app.institution"), sections))
    for admin in db.session.scalars(db.select(User).where(User.role == "admin", User.is_enabled.is_(True))):
        notifications.in_app(admin, summary["title"], f"{len(risky)} peserta kelas di bawah batas kehadiran.", link="/laporan")
    return f"{path.name} dibuat, {len(risky)} peserta di bawah batas kehadiran"
