import secrets
from datetime import timedelta

from werkzeug.security import check_password_hash, generate_password_hash

from ..extensions import db
from ..models import User, UserPreference
from ..permissions import ADMIN, LECTURER
from ..utils.clock import now
from ..utils.errors import AppError, Conflict, ValidationError
from . import audit, storage

MAX_FAILURES, LOCK_MINUTES = 5, 15
_DUMMY_HASH = generate_password_hash(secrets.token_hex(8))
INVALID = "Nama pengguna atau kata sandi salah."


def authenticate(username, password):
    """Verifikasi login dengan penguncian akun setelah gagal berulang."""
    user = db.session.scalar(db.select(User).where(User.username == username))
    if user is None:
        check_password_hash(_DUMMY_HASH, password)  # Samakan waktu respons agar nama akun tidak bisa ditebak.
        _fail(username, "akun tidak ada")
        raise AppError(INVALID)
    if user.locked_until and user.locked_until > now():
        _fail(username, "akun terkunci")
        raise AppError(f"Akun terkunci sementara. Coba lagi setelah pukul {user.locked_until:%H:%M}.")
    if not user.check_password(password):
        user.failed_logins += 1
        if user.failed_logins >= MAX_FAILURES:
            user.locked_until, user.failed_logins = now() + timedelta(minutes=LOCK_MINUTES), 0
        _fail(username, "kata sandi salah")
        raise AppError(INVALID)
    if not user.is_enabled:
        _fail(username, "akun nonaktif")
        raise AppError("Akun ini nonaktif. Hubungi administrator.")
    user.failed_logins, user.locked_until, user.last_login_at = 0, None, now()
    audit.record("login", "login_berhasil", f"{user.username} masuk", actor=user.username)
    return user


def _fail(username, reason):
    audit.record("login", "login_gagal", f"Login gagal untuk {username}: {reason}", actor=username)
    db.session.commit()  # Hitungan gagal harus tersimpan walau permintaan ditolak.


def check_strength(password, field="password"):
    if len(password) < 10 or password.isdigit() or password.isalpha():
        raise ValidationError({field: "Minimal 10 karakter dan berisi huruf serta angka."})


def create(username, full_name, role, email=None, password=None, must_change=True):
    """Kembalikan (user, kata_sandi_sementara). Kata sandi sementara hanya ditampilkan sekali."""
    if db.session.scalar(db.select(User.id).where(User.username == username)):
        raise ValidationError({"username": "Nama pengguna sudah dipakai."})
    if email and db.session.scalar(db.select(User.id).where(User.email == email)):
        raise ValidationError({"email": "Email sudah dipakai akun lain."})
    temporary = None
    if password:
        check_strength(password)
    else:
        password = temporary = temporary_password()
    user = User(username=username, full_name=full_name, role=role, email=email, must_change_password=must_change)
    user.set_password(password)
    db.session.add(user)
    db.session.flush()
    audit.record("crud", "tambah_pengguna", f"Akun {username} dengan peran {role} dibuat")
    return user, temporary


def temporary_password():
    return "Saas-" + secrets.token_hex(5) + "7a"


def reset_password(user):
    password = temporary_password()
    user.set_password(password)
    user.must_change_password, user.locked_until, user.failed_logins = True, None, 0
    audit.record("crud", "reset_kata_sandi", f"Kata sandi {user.username} direset")
    return password


def change_password(user, current, new):
    if not user.check_password(current):
        raise ValidationError({"current_password": "Kata sandi saat ini salah."})
    if current == new:
        raise ValidationError({"new_password": "Gunakan kata sandi yang berbeda."})
    check_strength(new, "new_password")
    user.set_password(new)
    user.must_change_password = False
    audit.record("login", "ganti_kata_sandi", f"{user.username} mengganti kata sandi")


def default_motion(role):
    """Dosen memulai dengan animasi minimal. Semua peran bisa mengubahnya di Profil."""
    return "minimal" if role == LECTURER else "aktif"


def preferences(user):
    row = user.preference
    return {"theme": row.theme if row else "sistem", "motion": (row and row.motion) or default_motion(user.role),
            "sound": row.sound_enabled if row else True, "browser": row.browser_enabled if row else True}


def save_preferences(user, changes):
    row = user.preference
    if row is None:
        row = user.preference = UserPreference(theme="sistem", sound_enabled=True, browser_enabled=True)
    for name, column in (("theme", "theme"), ("motion", "motion"), ("sound", "sound_enabled"), ("browser", "browser_enabled")):
        if changes.get(name) is not None:
            setattr(row, column, changes[name])
    db.session.flush()
    return preferences(user)


def set_photo(user, upload):
    name = storage.save_photo(upload)
    old, user.photo = user.photo, name
    db.session.flush()
    storage.discard("foto", old)
    audit.record("crud", "ganti_foto", f"Foto profil {user.username} diperbarui")


def remove_photo(user):
    old, user.photo = user.photo, None
    db.session.flush()
    storage.discard("foto", old)
    audit.record("crud", "hapus_foto", f"Foto profil {user.username} dihapus")


def update(user, data, acting_user):
    others = db.session.scalar(db.select(db.func.count(User.id)).where(
        User.role == ADMIN, User.is_enabled.is_(True), User.id != user.id))
    loses_admin = user.role == ADMIN and (data["role"] != ADMIN or not data["is_enabled"])
    if loses_admin and not others:
        raise Conflict("Sistem harus memiliki minimal satu administrator aktif.")
    if user.id == acting_user.id and not data["is_enabled"]:
        raise Conflict("Anda tidak bisa menonaktifkan akun sendiri.")
    if data["role"] != user.role and (user.student or user.lecturer):
        raise Conflict("Peran akun ini mengikuti data mahasiswa atau dosen yang terhubung.")
    duplicate = data["email"] and db.session.scalar(
        db.select(User.id).where(User.email == data["email"], User.id != user.id))
    if duplicate:
        raise ValidationError({"email": "Email sudah dipakai akun lain."})
    for name in ("full_name", "email", "role", "is_enabled"):
        setattr(user, name, data[name])
    audit.record("crud", "ubah_pengguna", f"Akun {user.username} diperbarui")


def delete(user, acting_user):
    if user.id == acting_user.id:
        raise Conflict("Anda tidak bisa menghapus akun sendiri.")
    audit.record("crud", "hapus_pengguna", f"Akun {user.username} dihapus")
    storage.discard("foto", user.photo)
    db.session.delete(user)
