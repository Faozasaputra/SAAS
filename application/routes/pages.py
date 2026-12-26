"""Halaman HTML. Data halaman diambil dari REST API oleh JavaScript."""
from functools import wraps
from urllib.parse import urlsplit

from flask import Blueprint, abort, jsonify, redirect, render_template, request, url_for
from flask_login import current_user, login_required, logout_user
from flask import session

from ..extensions import db
from ..forms import LoginForm
from ..permissions import can
from ..services import accounts, audit
from ..utils.errors import AppError
from .identity import begin_session

bp = Blueprint("pages", __name__)

# url, nama, ikon, izin, grup
MENU = (
    ("/", "Dashboard", "grid", "dashboard.read", "Ringkasan"),
    ("/alert", "Alert", "alert", "alerts.read", "Ringkasan"),
    ("/mahasiswa", "Mahasiswa", "users", "students.list", "Akademik"),
    ("/dosen", "Dosen", "person", "lecturers.write", "Akademik"),
    ("/mata-kuliah", "Mata kuliah", "book", "courses.read", "Akademik"),
    ("/kelas", "Kelas", "layers", "classes.read", "Akademik"),
    ("/tugas", "Tugas", "task", "assignments.read", "Akademik"),
    ("/nilai", "Nilai", "score", "grades.read", "Akademik"),
    ("/presensi", "Presensi", "check", "attendance.read", "Akademik"),
    ("/laporan", "Laporan", "file", "reports.read", "Operasional"),
    ("/otomatisasi", "Otomatisasi", "clock", "automation.manage", "Operasional"),
    ("/notifikasi", "Notifikasi", "bell", "notifications.read", "Operasional"),
    ("/pengguna", "Pengguna", "key", "users.manage", "Sistem"),
    ("/log", "Log aktivitas", "list", "logs.read", "Sistem"),
    ("/pengaturan", "Pengaturan", "sliders", "settings.manage", "Sistem"),
)


def menu_for(user):
    groups = {}
    for url, name, icon, permission, group in MENU:
        if can(user, permission):
            groups.setdefault(group, []).append({"url": url, "name": name, "icon": icon})
    return groups


def page(rule, title, permission=None):
    def decorate(view):
        @bp.get(rule, endpoint=view.__name__)
        @login_required
        @wraps(view)
        def wrapper(**kwargs):
            if current_user.must_change_password and rule != "/profil":
                return redirect(url_for("pages.profile"))
            if permission and not can(current_user, permission):
                abort(403)
            template, script = view(**kwargs)
            return render_template(template, title=title, script=script, menu=menu_for(current_user), record_id=next(iter(kwargs.values()), None))
        return wrapper
    return decorate


@bp.route("/login", methods=["GET", "POST"])
def login():
    if current_user.is_authenticated:
        return redirect(url_for("pages.dashboard"))
    form, error = LoginForm(), None
    if form.validate_on_submit():
        try:
            user = accounts.authenticate(form.username.data.strip(), form.password.data)
            begin_session(user)
            db.session.commit()
            if _wants_json():
                return jsonify(data={"redirect": _safe_next(), "name": user.full_name})
            return redirect(_safe_next())
        except AppError as failure:
            error = failure.message
    if form.is_submitted() and _wants_json():
        fields = {name: messages[0] for name, messages in form.errors.items()}
        return jsonify(error={"code": "login_failed", "message": error or "Lengkapi isian yang ditandai.", "fields": fields}), 401 if error else 422
    return render_template("login.html", form=form, error=error), 401 if error else 200


def _wants_json():
    return request.accept_mimetypes.best == "application/json"


def _safe_next():
    target = request.args.get("next", "")
    parts = urlsplit(target)
    if target.startswith("/") and not target.startswith("//") and "\\" not in target and not parts.netloc:
        return target
    return url_for("pages.dashboard")


@bp.post("/logout")
@login_required
def logout():
    audit.record("login", "logout", f"{current_user.username} keluar")
    db.session.commit()
    logout_user()
    session.clear()
    return redirect(url_for("pages.login"))


@bp.get("/healthz")
def healthz():
    db.session.execute(db.text("SELECT 1"))
    return jsonify(status="ok")


@page("/", "Dashboard", "dashboard.read")
def dashboard():
    return "dashboard.html", "dashboard"


@page("/mahasiswa", "Mahasiswa", "students.list")
def students():
    return "resource.html", "students"


@page("/mahasiswa/<int:student_id>", "Detail mahasiswa", "students.read")
def student(student_id):
    return "resource.html", "student"


@page("/dosen", "Dosen", "lecturers.write")
def lecturers():
    return "resource.html", "lecturers"


@page("/dosen/<int:lecturer_id>", "Detail dosen", "lecturers.read")
def lecturer(lecturer_id):
    return "resource.html", "lecturer"


@page("/mata-kuliah", "Mata kuliah", "courses.read")
def courses():
    return "resource.html", "courses"


@page("/kelas", "Kelas", "classes.read")
def classes():
    return "resource.html", "classes"


@page("/kelas/<int:class_id>", "Detail kelas", "classes.read")
def class_detail(class_id):
    return "resource.html", "class"


@page("/tugas", "Tugas", "assignments.read")
def assignments():
    return "resource.html", "assignments"


@page("/tugas/<int:assignment_id>", "Detail tugas", "assignments.read")
def assignment(assignment_id):
    return "resource.html", "assignment"


@page("/nilai", "Nilai", "grades.read")
def grades():
    return "resource.html", "grades"


@page("/presensi", "Presensi", "attendance.read")
def attendance():
    return "resource.html", "attendance"


@page("/alert", "Alert", "alerts.read")
def alerts():
    return "resource.html", "alerts"


@page("/notifikasi", "Notifikasi", "notifications.read")
def notifications():
    return "resource.html", "notifications"


@page("/laporan", "Laporan", "reports.read")
def reports():
    return "resource.html", "reports"


@page("/otomatisasi", "Otomatisasi", "automation.manage")
def automation():
    return "resource.html", "automation"


@page("/log", "Log aktivitas", "logs.read")
def logs():
    return "resource.html", "logs"


@page("/pengguna", "Pengguna", "users.manage")
def users():
    return "resource.html", "users"


@page("/pengaturan", "Pengaturan", "settings.manage")
def settings_page():
    return "resource.html", "settings"


@page("/profil", "Profil")
def profile():
    return "resource.html", "profile"
