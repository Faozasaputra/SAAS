from flask import Blueprint, Response, request, session
from flask_login import current_user, login_user, logout_user
from flask_wtf.csrf import generate_csrf

from ..extensions import db
from ..models import Semester, User
from ..models.people import MOTIONS, THEMES
from ..permissions import ROLES, permissions_of
from ..repositories.scope import get, photo_owners, search
from ..services import accounts, audit, settings, storage
from ..utils.clock import semester_number
from ..utils.errors import NotFound
from ..utils.api import PAGE_QUERY, endpoint, paginate
from ..utils.validation import Bool, Choice, Str
from . import serializers

bp = Blueprint("identity", __name__, url_prefix="/api")

LOGIN = {"username": Str(required=True, max=50), "password": Str(required=True, max=200)}
PASSWORD = {"current_password": Str(required=True, max=200), "new_password": Str(required=True, max=200)}
PROFILE = {"full_name": Str(required=True, max=120), "email": Str(max=120, email=True)}
UPDATE = {**PROFILE, "role": Choice(ROLES, required=True), "is_enabled": Bool(required=True)}
# Akun dosen dan mahasiswa dibuat dari halaman datanya agar selalu terhubung.
CREATE = {**PROFILE, "username": Str(required=True, max=50, min=3, pattern=r"[A-Za-z0-9._\-]+",
                                      message="Gunakan huruf, angka, titik, garis bawah, atau strip.")}
FILTER = {**PAGE_QUERY, "role": Choice(ROLES)}


def begin_session(user):
    session.clear()  # Cegah session fixation.
    session.permanent = True
    login_user(user)


PREFERENCES = {"theme": Choice(THEMES), "motion": Choice(MOTIONS), "sound": Bool(), "browser": Bool()}


def me():
    return {**serializers.user(current_user), "permissions": permissions_of(current_user.role), "preferences": accounts.preferences(current_user),
            "identity": identity(current_user), "institution": settings.get("app.institution"), "app_name": settings.get("app.name")}


def identity(user):
    """Data akademik pemilik akun. Angkatan berasal dari data mahasiswa, tidak pernah ditebak dari NIM."""
    if user.student:
        person = user.student
        active = db.session.scalar(db.select(Semester).where(Semester.is_active.is_(True)))
        return {"name": person.name, "nim": person.nim, "entry_year": person.entry_year, "program": person.program, "status": person.status,
                "email": person.email, "semester": semester_number(person.entry_year, active.start_date) if active else None}
    if user.lecturer:
        person = user.lecturer
        return {"name": person.name, "nidn": person.nidn, "program": person.program, "email": person.email}
    return None


@bp.get("/auth/csrf")
@endpoint("Token keamanan sesi saat ini", public=True)
def csrf_token():
    return {"csrf_token": generate_csrf()}


@bp.post("/auth/login")
@endpoint("Masuk dan memulai sesi", body=LOGIN, public=True)
def login(data):
    begin_session(accounts.authenticate(data["username"], data["password"]))
    return me()


@bp.post("/auth/logout")
@endpoint("Mengakhiri sesi")
def logout():
    audit.record("login", "logout", f"{current_user.username} keluar")
    logout_user()
    session.clear()
    return {"message": "Anda sudah keluar."}


@bp.get("/auth/me")
@endpoint("Profil dan izin pengguna saat ini")
def profile():
    return me()


@bp.put("/auth/password")
@endpoint("Mengganti kata sandi sendiri", body=PASSWORD)
def change_password(data):
    user = db.session.get(User, current_user.id)
    accounts.change_password(user, data["current_password"], data["new_password"])
    db.session.flush()
    begin_session(user)
    return {"message": "Kata sandi diperbarui."}


@bp.put("/preferences")
@endpoint("Menyimpan tema, animasi, dan suara", "profile.manage", body=PREFERENCES)
def save_preferences(data):
    return accounts.save_preferences(db.session.get(User, current_user.id), data)


@bp.put("/profile/photo")
@endpoint("Mengunggah foto profil JPG atau PNG (multipart, field file)", "profile.manage")
def upload_photo():
    user = db.session.get(User, current_user.id)
    accounts.set_photo(user, request.files.get("file"))
    return {"photo": serializers.photo(user)}


@bp.delete("/profile/photo")
@endpoint("Menghapus foto profil", "profile.manage")
def delete_photo():
    accounts.remove_photo(db.session.get(User, current_user.id))
    return {"photo": None}


@bp.get("/photos/<int:user_id>")
@endpoint("Foto profil sesuai cakupan peran", "photos.read")
def photo(user_id):
    user = get(photo_owners(current_user), User, user_id, "Foto tidak ditemukan.")
    if not user.photo:
        raise NotFound("Foto tidak ditemukan.")
    response = Response(storage.locate("foto", user.photo).read_bytes(), mimetype="image/jpeg")
    response.headers["Cache-Control"] = "private, max-age=86400"
    return response


@bp.get("/users")
@endpoint("Daftar pengguna", "users.manage", query=FILTER)
def users(args):
    query = search(db.select(User), args["q"], User.username, User.full_name, User.email)
    if args["role"]:
        query = query.where(User.role == args["role"])
    return paginate(query, args, serializers.user,
                    {"username": User.username, "full_name": User.full_name, "last_login_at": User.last_login_at}, "username")


@bp.post("/users")
@endpoint("Membuat akun administrator dengan kata sandi sementara", "users.manage", body=CREATE, status=201)
def create_user(data):
    user, password = accounts.create(data["username"], data["full_name"], "admin", data["email"])
    return {**serializers.user(user), "temporary_password": password}


@bp.put("/users/<int:user_id>")
@endpoint("Mengubah pengguna", "users.manage", body=UPDATE)
def update_user(user_id, data):
    user = get(db.select(User), User, user_id)
    accounts.update(user, data, current_user)
    return serializers.user(user)


@bp.post("/users/<int:user_id>/reset-password")
@endpoint("Membuat kata sandi sementara baru", "users.manage")
def reset_password(user_id):
    user = get(db.select(User), User, user_id)
    return {"username": user.username, "temporary_password": accounts.reset_password(user)}


@bp.delete("/users/<int:user_id>")
@endpoint("Menghapus pengguna", "users.manage")
def delete_user(user_id):
    accounts.delete(get(db.select(User), User, user_id), current_user)
    return {"message": "Pengguna dihapus."}
