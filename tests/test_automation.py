"""Alert, deduplikasi, email, worker, scheduler, dan backup."""
import json
import os
import subprocess
import sys
import time
from datetime import timedelta

import pytest
from apscheduler.schedulers.background import BackgroundScheduler
from aiosmtpd.controller import Controller
from sqlalchemy.exc import IntegrityError

from application.config import BASE_DIR
from application.extensions import db
from application.models import (ActivityLog, Alert, Attendance, AutomationJob, AutomationLog, Meeting, Notification, NotificationLog, Student, WorkerHeartbeat)
from application.services import alerts, backup, mailer, notifications
from application.utils.clock import TIMEZONE, now, today
from automation import jobs, runner
from automation.scheduler import PREFIX, ScheduleSync
from automation.worker import SingleInstance


def record(world, *statuses, member=0):
    for meeting, status in zip(world.meetings, statuses):
        meeting.status = "berlangsung"
        db.session.add(Attendance(meeting_id=meeting.id, enrollment_id=world.members[member].id, status=status))
    db.session.commit()


def only(rule="kehadiran", student=None):
    query = db.select(Alert).where(Alert.rule == rule).order_by(Alert.id)
    return db.session.scalars(query.where(Alert.student_id == student.id) if student else query).all()


def present_for_other(world):
    for meeting in world.meetings:
        db.session.add(Attendance(meeting_id=meeting.id, enrollment_id=world.members[1].id, status="hadir"))


def test_alert_tidak_ganda(world):
    present_for_other(world)
    record(world, "hadir", "hadir", "alpa", "alpa")
    assert alerts.check_attendance()["created"] == 1
    assert alerts.check_attendance()["repeated"] == 1
    items = only()
    assert len(items) == 1 and items[0].occurrences == 2 and items[0].priority == "warning"


def test_database_menolak_alert_terbuka_ganda(world):
    values = {"rule": "x", "dedup_key": "x:1", "open_key": "x:1", "priority": "warning", "title": "t", "message": "m"}
    db.session.add(Alert(**values))
    db.session.commit()
    db.session.add(Alert(**values))
    with pytest.raises(IntegrityError):
        db.session.commit()
    db.session.rollback()


def test_alert_naik_prioritas_lalu_pulih(world):
    present_for_other(world)
    record(world, "hadir", "hadir", "alpa", "alpa")
    alerts.check_attendance()
    rows = db.session.scalars(db.select(Attendance).where(Attendance.enrollment_id == world.members[0].id)).all()
    rows[1].status = "alpa"
    assert alerts.check_attendance()["escalated"] == 1 and only()[0].priority == "critical"
    for row in rows:
        row.status = "hadir"
    assert alerts.check_attendance()["resolved"] == 1
    first, recovery = only()
    assert (first.status, first.open_key) == ("resolved", None)
    assert (recovery.priority, recovery.status) == ("recovery", "resolved")


def test_siklus_alert_lewat_api(api, world):
    present_for_other(world)
    record(world, "alpa", "alpa", "alpa", "alpa")
    alerts.check_attendance()
    db.session.commit()
    alert_id = only()[0].id
    client = api("dosen1")
    assert client.post(f"/api/alerts/{alert_id}/acknowledge").get_json()["data"]["status"] == "acknowledged"
    assert client.post(f"/api/alerts/{alert_id}/acknowledge").status_code == 409
    assert client.post(f"/api/alerts/{alert_id}/resolve", {"note": "Sudah dihubungi"}).get_json()["data"]["resolved_by"] == "Dosen 1"
    assert api("dosen2").get(f"/api/alerts/{alert_id}").status_code == 404
    assert api("mhs1").post(f"/api/alerts/{alert_id}/resolve", {}).status_code == 403
    assert alerts.check_attendance()["suppressed"] == 1
    only()[0].resolved_at = now() - timedelta(hours=25)
    assert alerts.check_attendance()["created"] == 1


def test_presensi_kosong_dan_nilai_rendah(world):
    tally = alerts.check_missing_attendance()
    assert tally["created"] == 4 and {item.priority for item in only("presensi_kosong")} == {"information"}


def test_alert_membuat_notifikasi_untuk_pihak_terkait(world):
    present_for_other(world)
    record(world, "alpa", "alpa", "alpa", "alpa")
    alerts.check_attendance()
    items = db.session.scalars(db.select(Notification)).all()
    assert {item.user_id for item in items if item.channel == "in_app"} == {world.students[0].user_id, world.lecturers[0].user_id}
    assert {item.recipient for item in items if item.channel == "email"} == {"mhs1@example.com", "dosen1@example.com"}


def email(**extra):
    item = Notification(channel="email", recipient="a@example.com", title="Judul", body="Isi", **extra)
    db.session.add(item)
    db.session.commit()
    return item


def test_email_gagal_dicoba_ulang_sampai_batas():
    item = email()

    def broken(*_):
        raise mailer.MailError("server mati")
    for attempt in range(1, 6):
        item.next_attempt_at = None
        db.session.commit()
        notifications.dispatch_emails(broken)
        assert item.attempts == attempt and item.status == ("failed" if attempt == 5 else "retrying")
    assert notifications.due_emails() == []
    assert db.session.scalar(db.select(db.func.count(NotificationLog.id))) == 5
    notifications.requeue(item)
    assert notifications.dispatch_emails(lambda *_: None)["sent"] == 1 and item.status == "sent"


def test_email_belum_jatuh_tempo_tidak_dikirim():
    email(status="retrying", next_attempt_at=now() + timedelta(minutes=5))
    email(claimed_until=now() + timedelta(minutes=5))
    assert notifications.due_emails() == []


def test_email_terkirim_lewat_smtp_sungguhan(app, monkeypatch):
    class Mailbox:
        messages = []

        async def handle_DATA(self, server, session, envelope):
            self.messages.append((envelope.rcpt_tos, envelope.content.decode()))
            return "250 OK"

    server = Controller(Mailbox(), hostname="127.0.0.1", port=8026)
    server.start()
    try:
        for key, value in {"SMTP_HOST": "127.0.0.1", "SMTP_PORT": 8026, "SMTP_USE_TLS": False, "SMTP_USER": "", "MAIL_FROM": "saas@example.com"}.items():
            monkeypatch.setitem(app.config, key, value)
        item = email()
        assert "1 terkirim" in jobs.JOBS["email_dispatch"]()
        assert item.status == "sent" and Mailbox.messages[0][0] == ["a@example.com"] and "Subject: Judul" in Mailbox.messages[0][1]
        assert "SMTP terhubung" in jobs.JOBS["health_check"]()
    finally:
        server.stop()
    assert "SMTP tidak terhubung" in jobs.JOBS["health_check"]()
    assert only("email")[0].priority == "warning"


def test_email_menunggu_bila_smtp_belum_diatur():
    item = email()
    assert "SMTP belum diatur" in jobs.JOBS["email_dispatch"]()
    assert (item.status, item.attempts) == ("pending", 0)


def job(code):
    return db.session.scalar(db.select(AutomationJob).where(AutomationJob.code == code))


def test_jadwal_sama_hanya_dijalankan_sekali(app):
    assert runner.fire(app, "attendance_check") == "success"
    assert runner.fire(app, "attendance_check") is None
    assert db.session.scalar(db.select(db.func.count(AutomationLog.id))) == 1


def test_job_gagal_dicoba_ulang_lalu_membuat_alert(app, monkeypatch):
    def broken():
        raise RuntimeError("rusak")
    monkeypatch.setitem(jobs.JOBS, "attendance_check", broken)
    target = job("attendance_check")
    target.retry_delay_seconds = 0
    db.session.commit()
    assert runner.fire(app, "attendance_check") == "failed"
    assert runner.drain(app) == ["failed"] and runner.drain(app) == ["failed"] and runner.drain(app) == []
    db.session.rollback()
    runs = db.session.scalars(db.select(AutomationLog).order_by(AutomationLog.id)).all()
    assert [(run.attempt, run.trigger_type) for run in runs] == [(1, "schedule"), (2, "retry"), (3, "retry")]
    assert only("job")[0].priority == "critical"
    monkeypatch.setitem(jobs.JOBS, "attendance_check", lambda: "ok")
    runner.enqueue(target, "attendance_check@lagi", "manual")
    db.session.commit()
    runner.drain(app)
    db.session.rollback()
    assert only("job")[0].status == "resolved" and only("job")[1].priority == "recovery"


def test_permintaan_manual_dari_web_diambil_worker(app, api):
    client, target = api("admin"), job("health_check").id
    response = client.post(f"/api/automation/jobs/{target}/run")
    assert response.status_code == 202 and response.get_json()["data"]["status"] == "queued"
    assert client.post(f"/api/automation/jobs/{target}/run").status_code == 409
    assert runner.drain(app) == ["success"]
    assert client.get("/api/automation/runs").get_json()["data"][0]["status"] == "success"


def test_worker_menutup_eksekusi_terputus_dan_menyusulkan_jadwal(app):
    for item in db.session.scalars(db.select(AutomationJob)):
        item.is_enabled = item.code == "backup"
    job("backup").run_time = "00:00"
    db.session.add(AutomationLog(job_id=job("health_check").id, run_key="lama", trigger_type="schedule", status="running"))
    db.session.commit()
    assert runner.recover(app) == (1, ["backup"])
    assert runner.recover(app) == (0, [])


def test_scheduler_mengikuti_perubahan_database(app):
    scheduler = BackgroundScheduler(timezone=TIMEZONE)
    scheduler.start(paused=True)
    sync = ScheduleSync(app, scheduler)
    sync()
    assert len(scheduler.get_jobs()) == 8
    db.session.rollback()
    job("backup").is_enabled = False
    job("attendance_check").run_time = "09:30"
    db.session.commit()
    sync()
    sync()
    ids = [item.id for item in scheduler.get_jobs()]
    assert len(ids) == len(set(ids)) == 7 and PREFIX + "backup" not in ids
    assert "hour='9', minute='30'" in str(scheduler.get_job(PREFIX + "attendance_check").trigger)
    scheduler.shutdown()


def test_hanya_satu_worker_mendapat_kunci(app):
    first, second = SingleInstance(app), SingleInstance(app)
    assert first.acquire() and not second.acquire()
    first.release()
    assert second.acquire() and second.held()
    second.release()


def test_laporan_harian(app, world):
    record(world, "alpa", "alpa", "alpa", "alpa")
    assert "dibuat" in jobs.JOBS["daily_report"]()
    path = app.config["REPORT_DIR"] / f"laporan-harian-{today():%Y%m%d}.pdf"
    assert path.read_bytes().startswith(b"%PDF")
    assert db.session.scalar(db.select(Notification.id).where(Notification.user_id == world.admin.id))


def test_backup_dan_pemulihan(app, world):
    path, rows, _ = backup.create()
    assert rows > 20
    db.session.execute(db.delete(Meeting))
    db.session.execute(db.update(Student).values(name="Rusak"))
    db.session.commit()
    backup.restore(path)
    db.session.rollback()
    assert db.session.scalar(db.select(db.func.count(Meeting.id))) == 4
    assert db.session.scalar(db.select(Student.name).where(Student.nim == "M1")) == "Mahasiswa 1"


def test_backup_rusak_ditolak(app, world, tmp_path):
    import zipfile
    path, _, _ = backup.create()
    broken = tmp_path / "rusak.zip"
    with zipfile.ZipFile(path) as source, zipfile.ZipFile(broken, "w") as target:
        for name in source.namelist():
            target.writestr(name, json.dumps([]) if name == "students.json" else source.read(name))
    with pytest.raises(ValueError):
        backup.restore(broken)


def _matches_spawned_pid(recorded_pid, popen_pid):
    """Pada Windows venv, Scripts/python.exe (venvlauncher) melahirkan child python.exe."""
    if recorded_pid == popen_pid:
        return True
    if os.name != "nt" or not recorded_pid:
        return False
    import ctypes
    from ctypes import wintypes

    class PROCESSENTRY32(ctypes.Structure):
        _fields_ = [
            ("dwSize", wintypes.DWORD),
            ("cntUsage", wintypes.DWORD),
            ("th32ProcessID", wintypes.DWORD),
            ("th32DefaultHeapID", ctypes.c_size_t),
            ("th32ModuleID", wintypes.DWORD),
            ("cntThreads", wintypes.DWORD),
            ("th32ParentProcessID", wintypes.DWORD),
            ("pcPriClassBase", wintypes.LONG),
            ("dwFlags", wintypes.DWORD),
            ("szExeFile", ctypes.c_char * 260),
        ]

    kernel32 = ctypes.windll.kernel32
    snap = kernel32.CreateToolhelp32Snapshot(0x00000002, 0)
    if snap == wintypes.HANDLE(-1).value:
        return False
    try:
        entry = PROCESSENTRY32()
        entry.dwSize = ctypes.sizeof(PROCESSENTRY32)
        ok = kernel32.Process32First(snap, ctypes.byref(entry))
        while ok:
            if entry.th32ProcessID == recorded_pid:
                return entry.th32ParentProcessID == popen_pid
            ok = kernel32.Process32Next(snap, ctypes.byref(entry))
        return False
    finally:
        kernel32.CloseHandle(snap)


def test_proses_worker_berjalan_terpisah(app):
    """Menjalankan dua proses worker sungguhan. Proses kedua harus langsung selesai."""
    environment = {**os.environ, "DB_NAME": app.config["SQLALCHEMY_DATABASE_URI"].database, "SECRET_KEY": "uji", "SMTP_HOST": ""}
    command = [sys.executable, "-m", "automation.worker"]
    for item in db.session.scalars(db.select(AutomationJob)):
        item.is_enabled = item.code == "health_check"
    db.session.add(AutomationLog(job_id=job("health_check").id, run_key="manual-uji", trigger_type="manual", status="queued"))
    db.session.commit()
    first = subprocess.Popen(command, cwd=BASE_DIR, env=environment, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    try:
        status = None
        for _ in range(60):
            time.sleep(0.5)
            db.session.rollback()
            status = db.session.scalar(db.select(AutomationLog.status).where(AutomationLog.run_key == "manual-uji"))
            if status == "success":
                break
        assert status == "success"
        recorded_pid = db.session.scalar(db.select(WorkerHeartbeat.pid))
        assert _matches_spawned_pid(recorded_pid, first.pid)
        second = subprocess.run(command, cwd=BASE_DIR, env=environment, capture_output=True, text=True, timeout=30)
        assert second.returncode == 0 and "sudah aktif" in second.stdout
    finally:
        first.terminate()
        first.wait(10)


def test_job_tanpa_pekerjaan_tidak_memenuhi_log(app, world):
    code = "file_import"
    item = db.session.scalar(db.select(AutomationJob).where(AutomationJob.code == code))
    for index in range(3):
        runner.execute(app, runner.enqueue(item, f"{code}@uji-{index}", "schedule"))
    db.session.rollback()
    rows = db.session.scalars(db.select(AutomationLog).where(AutomationLog.job_id == item.id)).all()
    assert [(row.status, row.summary) for row in rows] == [("success", runner.IDLE)]
    assert db.session.scalar(db.select(db.func.count(ActivityLog.id)).where(ActivityLog.actor == "worker")) == 0
