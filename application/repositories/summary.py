"""Query agregat presensi. Pertemuan dihitung hanya bila berstatus berlangsung dan tanggalnya sudah tiba."""
from sqlalchemy import and_, case, func, select

from ..extensions import db
from ..models import Attendance, Class, Enrollment, Meeting, Semester, Student
from ..utils.clock import today


def _held():
    return and_(Meeting.status == "berlangsung", Meeting.date <= today())


def attendance_rows(counted, class_ids=None, student_id=None, active_only=False):
    """Satu baris per peserta kelas: jumlah pertemuan berlangsung dan jumlah hadir.

    Pertemuan yang berlangsung tanpa catatan presensi tetap masuk pembagi.
    """
    held = select(Meeting.class_id, func.count(Meeting.id).label("held")).where(_held()).group_by(Meeting.class_id).subquery()
    marks = (
        select(Attendance.enrollment_id,
               func.sum(case((Attendance.status.in_(counted), 1), else_=0)).label("present"),
               func.sum(case((Attendance.status == "izin", 1), else_=0)).label("izin"),
               func.sum(case((Attendance.status == "sakit", 1), else_=0)).label("sakit"),
               func.sum(case((Attendance.status == "alpa", 1), else_=0)).label("alpa"))
        .join(Meeting, Meeting.id == Attendance.meeting_id).where(_held()).group_by(Attendance.enrollment_id).subquery()
    )
    query = (
        select(Enrollment, func.coalesce(held.c.held, 0), func.coalesce(marks.c.present, 0),
               func.coalesce(marks.c.izin, 0), func.coalesce(marks.c.sakit, 0), func.coalesce(marks.c.alpa, 0))
        .join(Class, Class.id == Enrollment.class_id)
        .join(Semester, Semester.id == Class.semester_id)
        .outerjoin(held, held.c.class_id == Enrollment.class_id)
        .outerjoin(marks, marks.c.enrollment_id == Enrollment.id)
        .options(db.joinedload(Enrollment.student).joinedload(Student.user), db.joinedload(Enrollment.klass).joinedload(Class.course))
        .order_by(Enrollment.id)
    )
    if class_ids is not None:
        query = query.where(Enrollment.class_id.in_(class_ids))
    if student_id is not None:
        query = query.where(Enrollment.student_id == student_id)
    if active_only:
        query = query.where(Semester.is_active.is_(True))
    return [(row[0], *(int(value) for value in row[1:])) for row in db.session.execute(query)]


def meeting_trend(counted, class_ids=None, student_id=None):
    """(nomor pertemuan, hadir, seharusnya hadir) semester aktif. Pembaginya sama dengan attendance_rows."""
    present = case((Attendance.status.in_(counted), 1), else_=0)
    query = (select(Meeting.number, func.coalesce(func.sum(present), 0), func.count(Enrollment.id))
             .join(Class, Class.id == Meeting.class_id).join(Semester, Semester.id == Class.semester_id)
             .join(Enrollment, Enrollment.class_id == Class.id)
             .outerjoin(Attendance, and_(Attendance.meeting_id == Meeting.id, Attendance.enrollment_id == Enrollment.id))
             .where(_held(), Semester.is_active.is_(True)).group_by(Meeting.number).order_by(Meeting.number))
    if class_ids is not None:
        query = query.where(Meeting.class_id.in_(class_ids))
    if student_id is not None:
        query = query.where(Enrollment.student_id == student_id)
    return [(number, int(present), int(total)) for number, present, total in db.session.execute(query)]
