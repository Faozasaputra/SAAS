"""Pengujian memakai MySQL pada database TEST_DB_NAME. Isinya dihapus di setiap pengujian."""
from datetime import timedelta

import pytest
from flask import g
from sqlalchemy import text

from application import create_app
from application.commands import init_data
from application.config import TestConfig
from application.extensions import db
from application.models import Class, Course, Enrollment, Lecturer, Meeting, Semester, Student, User
from application.services import grading
from application.utils.clock import today

PASSWORD = "KataSandi123"


@pytest.fixture(scope="session")
def app(tmp_path_factory):
    folder = tmp_path_factory.mktemp("saas")

    class Settings(TestConfig):
        WTF_CSRF_ENABLED = False
        REPORT_DIR, BACKUP_DIR, LOG_DIR, DATA_DIR = folder / "reports", folder / "backups", folder / "logs", folder / "data"
        SMTP_HOST = ""
        MAIL_FROM = ""

    application = create_app(Settings)
    name = application.config["SQLALCHEMY_DATABASE_URI"].database
    assert "test" in name, "TEST_DB_NAME harus mengandung kata test agar data asli tidak terhapus."
    with application.app_context():
        db.drop_all()
        db.create_all()
        db.session.execute(text("CREATE TABLE IF NOT EXISTS alembic_version (version_num VARCHAR(32) NOT NULL PRIMARY KEY)"))
        db.session.execute(text("REPLACE INTO alembic_version VALUES ('uji')"))
        db.session.commit()
    yield application
    with application.app_context():
        db.session.execute(text("DROP TABLE alembic_version"))
        db.session.commit()
        db.drop_all()


@pytest.fixture(autouse=True)
def context(app):
    with app.app_context():
        db.session.execute(text("SET FOREIGN_KEY_CHECKS=0"))
        for table in db.metadata.sorted_tables:
            db.session.execute(table.delete())
        db.session.execute(text("SET FOREIGN_KEY_CHECKS=1"))
        db.session.commit()
        init_data()
        yield


@pytest.fixture
def world():
    """Dua dosen dengan masing-masing satu kelas, tiga mahasiswa, dan empat pertemuan."""
    def account(username, name, role):
        user = User(username=username, full_name=name, email=f"{username}@example.com", role=role)
        user.set_password(PASSWORD)
        return user

    admin = account("admin", "Admin", "admin")
    lecturers = [Lecturer(nidn=f"D{i}", name=f"Dosen {i}", email=f"dosen{i}@example.com", program="Informatika",
                          user=account(f"dosen{i}", f"Dosen {i}", "dosen")) for i in (1, 2)]
    students = [Student(nim=f"M{i}", name=f"Mahasiswa {i}", email=f"mhs{i}@example.com", program="Informatika", entry_year=2024,
                        user=account(f"mhs{i}", f"Mahasiswa {i}", "mahasiswa")) for i in (1, 2, 3)]
    semester = Semester(code="S1", name="Semester 1", start_date=today() - timedelta(days=60), end_date=today() + timedelta(days=60), is_active=True)
    courses = [Course(code=f"MK{i}", name=f"Mata Kuliah {i}", credits=3) for i in (1, 2)]
    classes = [Class(course=courses[i], semester=semester, lecturer=lecturers[i], code="A", capacity=3) for i in (0, 1)]
    members = [Enrollment(klass=classes[0], student=students[0]), Enrollment(klass=classes[0], student=students[1]),
               Enrollment(klass=classes[1], student=students[2])]
    meetings = [Meeting(klass=classes[0], number=i, date=today() - timedelta(days=30 - i)) for i in range(1, 5)]
    db.session.add_all([admin, *lecturers, *students, semester, *courses, *classes, *members, *meetings])
    for klass in classes:
        grading.add_default_components(klass)
    db.session.commit()

    class World:
        pass

    result = World()
    result.admin, result.lecturers, result.students, result.semester = admin, lecturers, students, semester
    result.courses, result.classes, result.members, result.meetings = courses, classes, members, meetings
    return result


def forget_request():
    """Konteks uji hidup lebih lama dari satu permintaan. Buang pengguna dan pengaturan yang tersimpan di g."""
    for name in list(g):
        g.pop(name)


class Api:
    """Client uji per peran. Setiap permintaan memakai konteks aplikasi sendiri seperti di server."""

    def __init__(self, app, username=None):
        self.app, self.client = app, app.test_client()
        if username:
            forget_request()
            response = self.client.post("/api/auth/login", json={"username": username, "password": PASSWORD})
            assert response.status_code == 200, response.get_json()

    def __getattr__(self, method):
        def call(url, body=None, **kwargs):
            if body is not None:
                kwargs["json"] = body
            db.session.commit()
            forget_request()
            response = getattr(self.client, method)(url, **kwargs)
            forget_request()
            db.session.rollback()
            db.session.expire_all()
            return response
        return call


@pytest.fixture
def api(app, world):
    return lambda username=None: Api(app, username)
