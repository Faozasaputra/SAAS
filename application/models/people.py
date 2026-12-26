from flask_login import UserMixin
from werkzeug.security import check_password_hash, generate_password_hash

from ..extensions import db
from ..permissions import ROLES
from .base import Timestamps, fk, one_of

STUDENT_STATUS = ("aktif", "cuti", "lulus", "nonaktif")
LECTURER_STATUS = ("aktif", "nonaktif")
THEMES = ("sistem", "terang", "gelap")
MOTIONS = ("aktif", "minimal", "nonaktif")


class User(UserMixin, Timestamps, db.Model):
    __tablename__ = "users"
    __table_args__ = (one_of("role", ROLES, "role"),)
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(50), nullable=False, unique=True)
    full_name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(120), unique=True)
    role = db.Column(db.String(20), nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    is_enabled = db.Column(db.Boolean, nullable=False, default=True)
    must_change_password = db.Column(db.Boolean, nullable=False, default=False)
    # Naik setiap kali kata sandi berubah, sehingga sesi lama tidak berlaku lagi.
    session_version = db.Column(db.Integer, nullable=False, default=1)
    failed_logins = db.Column(db.Integer, nullable=False, default=0)
    locked_until = db.Column(db.DateTime)
    last_login_at = db.Column(db.DateTime)
    photo = db.Column(db.String(80))  # Nama berkas di folder foto. Isinya tidak disimpan di database.

    preference = db.relationship("UserPreference", back_populates="user", uselist=False, cascade="all, delete-orphan", passive_deletes=True)
    student = db.relationship("Student", back_populates="user", uselist=False)
    lecturer = db.relationship("Lecturer", back_populates="user", uselist=False)

    @property
    def is_active(self):
        return self.is_enabled

    def get_id(self):
        return f"{self.id}:{self.session_version or 1}"

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)
        self.session_version = (self.session_version or 0) + 1

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)


class UserPreference(Timestamps, db.Model):
    """Pilihan tampilan milik satu pengguna. NULL berarti mengikuti nilai bawaan peran."""
    __tablename__ = "user_preferences"
    __table_args__ = (one_of("theme", THEMES, "theme"), one_of("motion", MOTIONS, "motion"))
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, autoincrement=False)
    theme = db.Column(db.String(10), nullable=False, default="sistem")
    motion = db.Column(db.String(10))
    sound_enabled = db.Column(db.Boolean, nullable=False, default=True)
    browser_enabled = db.Column(db.Boolean, nullable=False, default=True)

    user = db.relationship("User", back_populates="preference")


class Student(Timestamps, db.Model):
    __tablename__ = "students"
    __table_args__ = (one_of("status", STUDENT_STATUS, "status"),)
    id = db.Column(db.Integer, primary_key=True)
    user_id = fk("users.id", nullable=True, ondelete="SET NULL", unique=True)
    nim = db.Column(db.String(20), nullable=False, unique=True)
    name = db.Column(db.String(120), nullable=False, index=True)
    email = db.Column(db.String(120), unique=True)
    phone = db.Column(db.String(20))
    program = db.Column(db.String(80), nullable=False, index=True)
    entry_year = db.Column(db.SmallInteger, nullable=False, index=True)
    status = db.Column(db.String(20), nullable=False, default="aktif", index=True)

    user = db.relationship("User", back_populates="student")
    enrollments = db.relationship("Enrollment", back_populates="student", passive_deletes="all")


class Lecturer(Timestamps, db.Model):
    __tablename__ = "lecturers"
    __table_args__ = (one_of("status", LECTURER_STATUS, "status"),)
    id = db.Column(db.Integer, primary_key=True)
    user_id = fk("users.id", nullable=True, ondelete="SET NULL", unique=True)
    nidn = db.Column(db.String(20), nullable=False, unique=True)
    name = db.Column(db.String(120), nullable=False, index=True)
    email = db.Column(db.String(120), unique=True)
    phone = db.Column(db.String(20))
    program = db.Column(db.String(80), nullable=False)
    status = db.Column(db.String(20), nullable=False, default="aktif", index=True)

    user = db.relationship("User", back_populates="lecturer")
    classes = db.relationship("Class", back_populates="lecturer", passive_deletes="all")
