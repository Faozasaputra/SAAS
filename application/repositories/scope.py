"""Pembatasan data per peran. Semua query akademik dimulai dari sini."""
from sqlalchemy import false, or_, select

from ..extensions import db
from ..models import Alert, Assignment, Class, Enrollment, Import, Lecturer, Meeting, Student, User
from ..permissions import ADMIN, LECTURER
from ..utils.errors import NotFound


def class_ids(user):
    """Subquery id kelas yang boleh dilihat, atau None untuk administrator."""
    if user.role == ADMIN:
        return None
    if user.role == LECTURER:
        return select(Class.id).where(Class.lecturer_id == (user.lecturer.id if user.lecturer else 0))
    return select(Enrollment.class_id).where(Enrollment.student_id == (user.student.id if user.student else 0))


def students(user):
    query = select(Student)
    if user.role == ADMIN:
        return query
    if user.role == LECTURER:
        members = select(Enrollment.student_id).where(Enrollment.class_id.in_(class_ids(user)))
        return query.where(Student.id.in_(members))
    return query.where(Student.user_id == user.id)


def classes(user):
    query = select(Class)
    ids = class_ids(user)
    return query if ids is None else query.where(Class.id.in_(ids))


def enrollments(user):
    query = select(Enrollment)
    if user.role == ADMIN:
        return query
    if user.role == LECTURER:
        return query.where(Enrollment.class_id.in_(class_ids(user)))
    return query.where(Enrollment.student_id == (user.student.id if user.student else 0))


def meetings(user):
    ids = class_ids(user)
    return select(Meeting) if ids is None else select(Meeting).where(Meeting.class_id.in_(ids))


def assignments(user):
    """Mahasiswa tidak melihat draf."""
    query, ids = select(Assignment).join(Meeting, Meeting.id == Assignment.meeting_id), class_ids(user)
    if ids is not None:
        query = query.where(Meeting.class_id.in_(ids))
    return query if user.role in (ADMIN, LECTURER) else query.where(Assignment.status != "draf")


def imports(user):
    """Berkas nilai dan presensi. Dosen hanya melihat berkas untuk kelasnya."""
    query, ids = select(Import).where(Import.kind != "mahasiswa"), class_ids(user)
    return query if ids is None else query.where(Import.class_id.in_(ids))


def photo_owners(user):
    """Pengguna yang fotonya boleh dilihat."""
    query = select(User)
    if user.role == ADMIN:
        return query
    ids = class_ids(user)
    if user.role == LECTURER:
        related = select(Student.user_id).join(Enrollment).where(Enrollment.class_id.in_(ids), Student.user_id.isnot(None))
    else:
        related = select(Lecturer.user_id).join(Class).where(Class.id.in_(ids), Lecturer.user_id.isnot(None))
    return query.where(or_(User.id == user.id, User.id.in_(related)))


def alerts(user):
    query = select(Alert)
    if user.role == ADMIN:
        return query
    if user.role == LECTURER:
        return query.where(Alert.class_id.in_(class_ids(user)))
    if user.student is None:
        return query.where(false())
    return query.where(Alert.student_id == user.student.id)


def get(query, model, item_id, message="Data tidak ditemukan."):
    """Ambil satu baris di dalam cakupan. Di luar cakupan diperlakukan sebagai tidak ada."""
    item = db.session.scalar(query.where(model.id == item_id))
    if item is None:
        raise NotFound(message)
    return item


def search(query, text, *columns):
    if not text:
        return query
    pattern = "%" + text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
    return query.where(or_(*(column.like(pattern, escape="\\") for column in columns)))
