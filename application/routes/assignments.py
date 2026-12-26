"""Tugas, pengumpulan, dan penilaian."""
from flask import Blueprint, request
from flask_login import current_user

from ..extensions import db
from ..models import Assignment, Class, Course, Enrollment, Meeting, Semester, Student, Submission
from ..models.academic import ASSIGNMENT_KINDS, ASSIGNMENT_STATUS
from ..permissions import STUDENT
from ..repositories import scope
from ..services import assignments, storage
from ..utils.api import PAGE_QUERY, download, endpoint, paginate
from ..utils.errors import Forbidden, NotFound
from ..utils.validation import Bool, Choice, Dec, Int, ListOf, Moment, Str, validate
from . import serializers
from .activity import find_meeting

bp = Blueprint("assignments", __name__, url_prefix="/api")

ASSIGNMENT = {"meeting_id": Int(required=True), "title": Str(required=True, max=160), "description": Str(max=5000), "kind": Choice(ASSIGNMENT_KINDS, required=True),
              "component_id": Int(), "weight": Dec(min=0, max=100), "due_at": Moment(required=True), "allow_late": Bool(default=True),
              "status": Choice(ASSIGNMENT_STATUS, required=True)}
SCORES = {"items": ListOf({"enrollment_id": Int(required=True), "score": Dec(min=0, max=100), "feedback": Str(max=1000)})}
ANSWER = {"answer": Str(max=10000), "link": Str(max=500)}


def find_assignment(assignment_id):
    return scope.get(scope.assignments(current_user), Assignment, assignment_id, "Tugas tidak ditemukan.")


def own_enrollment(class_id):
    member = db.session.scalar(scope.enrollments(current_user).where(Enrollment.class_id == class_id)) if current_user.role == STUDENT else None
    if member is None:
        raise Forbidden("Hanya peserta kelas yang bisa mengumpulkan tugas.")
    return member


@bp.get("/assignments")
@endpoint("Daftar tugas sesuai cakupan peran", "assignments.read",
          query={**PAGE_QUERY, "class_id": Int(), "meeting_id": Int(), "status": Choice(ASSIGNMENT_STATUS), "todo": Bool(), "active": Bool()})
def listing(args):
    """todo: mahasiswa melihat yang belum dikumpulkan, dosen melihat yang menunggu penilaian."""
    query = scope.assignments(current_user).join(Class, Class.id == Meeting.class_id).join(Semester).join(Course)
    query = scope.search(query, args["q"], Assignment.title, Course.name)
    for name, column in (("class_id", Meeting.class_id), ("meeting_id", Assignment.meeting_id), ("status", Assignment.status)):
        if args[name]:
            query = query.where(column == args[name])
    if args["active"] is not None:
        query = query.where(Semester.is_active.is_(args["active"]))
    is_student = current_user.role == STUDENT
    own = db.select(Submission.assignment_id).where(db.or_(Submission.submitted_at.isnot(None), Submission.score.isnot(None)))
    if is_student:
        own = own.where(Submission.enrollment_id.in_(scope.enrollments(current_user).with_only_columns(Enrollment.id)))
    waiting = db.select(Submission.assignment_id).where(Submission.submitted_at.isnot(None), Submission.score.is_(None))
    if args["todo"] is not None:
        if is_student:
            query = query.where(Assignment.status == "aktif", Assignment.id.not_in(own)) if args["todo"] else query.where(Assignment.id.in_(own))
        else:
            query = query.where(Assignment.id.in_(waiting) if args["todo"] else Assignment.id.not_in(waiting))
    rows, meta = paginate(query, args, lambda item: item, {"due_at": Assignment.due_at, "title": Assignment.title, "id": Assignment.id}, "due_at")
    return _decorate(rows, is_student), meta


def _decorate(rows, is_student):
    ids = [item.id for item in rows]
    if is_student:
        marks = {row.assignment_id: row for row in db.session.scalars(db.select(Submission).where(
            Submission.assignment_id.in_(ids), Submission.enrollment_id.in_(scope.enrollments(current_user).with_only_columns(Enrollment.id))))}
        return [{**serializers.assignment(item), "submission": serializers.submission(marks.get(item.id), item.due_at)} for item in rows]
    counts = {row[0]: row[1:] for row in db.session.execute(db.select(
        Submission.assignment_id, db.func.count(Submission.submitted_at), db.func.count(Submission.score),
        db.func.sum(db.case((db.and_(Submission.submitted_at.isnot(None), Submission.score.is_(None)), 1), else_=0)))
        .where(Submission.assignment_id.in_(ids)).group_by(Submission.assignment_id))}
    members = dict(db.session.execute(db.select(Enrollment.class_id, db.func.count()).where(
        Enrollment.class_id.in_({item.meeting.class_id for item in rows})).group_by(Enrollment.class_id)).all())
    result = []
    for item in rows:
        submitted, graded, waiting = counts.get(item.id, (0, 0, 0))
        result.append({**serializers.assignment(item), "members": members.get(item.meeting.class_id, 0), "submitted": submitted, "graded": graded, "waiting": int(waiting)})
    return result


@bp.post("/assignments")
@endpoint("Membuat tugas pada satu pertemuan", "assignments.write", body=ASSIGNMENT, status=201)
def create(data):
    return serializers.assignment(assignments.save(find_meeting(data["meeting_id"]), data))


@bp.get("/assignments/<int:assignment_id>")
@endpoint("Detail tugas. Mahasiswa juga menerima pengumpulannya sendiri", "assignments.read")
def detail(assignment_id):
    return _decorate([find_assignment(assignment_id)], current_user.role == STUDENT)[0]


@bp.put("/assignments/<int:assignment_id>")
@endpoint("Mengubah tugas", "assignments.write", body=ASSIGNMENT)
def update(assignment_id, data):
    return serializers.assignment(assignments.save(find_meeting(data["meeting_id"]), data, find_assignment(assignment_id)))


@bp.delete("/assignments/<int:assignment_id>")
@endpoint("Menghapus tugas tanpa pengumpulan", "assignments.write")
def delete(assignment_id):
    assignments.delete(find_assignment(assignment_id))
    return {"message": "Tugas dihapus."}


@bp.get("/assignments/<int:assignment_id>/submissions")
@endpoint("Pengumpulan seluruh peserta untuk satu tugas", "assignments.write")
def submissions(assignment_id):
    item = find_assignment(assignment_id)
    rows = db.session.execute(
        db.select(Enrollment, Submission).join(Student, Student.id == Enrollment.student_id)
        .outerjoin(Submission, db.and_(Submission.enrollment_id == Enrollment.id, Submission.assignment_id == item.id))
        .where(Enrollment.class_id == item.meeting.class_id).options(db.contains_eager(Enrollment.student).joinedload(Student.user)).order_by(Student.nim))
    return [{"enrollment_id": member.id, "nim": member.student.nim, "name": member.student.name, "entry_year": member.student.entry_year,
             "photo": serializers.photo(member.student.user), "submission": serializers.submission(row, item.due_at)} for member, row in rows]


@bp.put("/assignments/<int:assignment_id>/scores")
@endpoint("Memberi nilai dan feedback, lalu menghitung ulang nilai akhir", "assignments.write", body=SCORES)
def score(assignment_id, data):
    return {"saved": assignments.grade(find_assignment(assignment_id), data["items"])}


@bp.post("/assignments/<int:assignment_id>/submission")
@endpoint("Mengumpulkan atau mengganti jawaban (multipart, field answer, link, file)", "submissions.write", status=201)
def submit(assignment_id):
    item = find_assignment(assignment_id)
    data = validate(ANSWER, request.form.to_dict())
    row = assignments.submit(item, own_enrollment(item.meeting.class_id), data["answer"], data["link"], request.files.get("file"))
    return serializers.submission(row, item.due_at)


@bp.get("/submissions/<int:submission_id>/file")
@endpoint("Mengunduh berkas pengumpulan", "assignments.read")
def submitted_file(submission_id):
    members = scope.enrollments(current_user).with_only_columns(Enrollment.id)
    row = scope.get(db.select(Submission).where(Submission.enrollment_id.in_(members)), Submission, submission_id, "Pengumpulan tidak ditemukan.")
    if not row.file_path:
        raise NotFound("Pengumpulan ini tidak memiliki berkas.")
    return download(storage.locate("pengumpulan", row.file_path).read_bytes(), row.file_name, "application/octet-stream")
