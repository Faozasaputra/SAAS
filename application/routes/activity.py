"""Nilai, komposisi, pertemuan, presensi, dan berkas nilai atau presensi."""
from flask import Blueprint, request
from flask_login import current_user

from ..extensions import db
from ..models import Attendance, Class, Enrollment, GradeHistory, Import, Meeting, Semester, Student
from ..models.academic import ATTENDANCE_STATUS, COMPONENT_KINDS, MEETING_STATUS
from ..repositories import scope
from ..services import academic, alerts, attendance, audit, gradebook, grading, reports, storage
from ..utils.api import MIME, download, endpoint
from ..utils.errors import NotFound
from ..utils.validation import Bool, Choice, Clock, Date, Dec, Int, ListOf, Str
from . import serializers
from .academic import find_class

bp = Blueprint("activity", __name__, url_prefix="/api")

SCORE = Dec(min=0, max=100)
GRADES = {"items": ListOf({"enrollment_id": Int(required=True), "scores": ListOf({"component_id": Int(required=True), "score": SCORE}, max=20)})}
COMPONENTS = {"items": ListOf({"id": Int(), "name": Str(required=True, max=60), "kind": Choice(COMPONENT_KINDS, required=True),
                               "weight": Dec(required=True, min=0.01, max=100)}, max=20)}
MEETING = {"number": Int(required=True, min=1, max=32), "date": Date(required=True), "topic": Str(max=160), "description": Str(max=1000),
           "status": Choice(MEETING_STATUS, default="terjadwal")}
PRESENCE = {"items": ListOf({"enrollment_id": Int(required=True), "status": Choice(ATTENDANCE_STATUS, required=True), "note": Str(max=160), "arrived_at": Clock()})}


def find_meeting(meeting_id):
    return scope.get(scope.meetings(current_user), Meeting, meeting_id, "Pertemuan tidak ditemukan.")


@bp.get("/grades")
@endpoint("Rekap nilai dan komposisinya sesuai cakupan peran", "grades.read", query={"class_id": Int(), "active": Bool(default=True)})
def grades(args):
    query = scope.enrollments(current_user).join(Student).join(Class, Class.id == Enrollment.class_id).join(Semester)
    if args["class_id"]:
        query = query.where(Enrollment.class_id == args["class_id"])
    elif args["active"]:
        query = query.where(Semester.is_active.is_(True))
    query = query.options(db.joinedload(Enrollment.grade), db.contains_eager(Enrollment.student).joinedload(Student.user)).order_by(Enrollment.class_id, Student.nim)
    by_class, details = grading.rows(db.session.scalars(query.limit(2000)))
    return ([serializers.grade(member, detail) for member, detail in details],
            {"components": {str(key): [serializers.component(item) for item in items] for key, items in by_class.items()}})


@bp.put("/grades/classes/<int:class_id>")
@endpoint("Menyimpan nilai satu kelas dan menghitung nilai akhir", "grades.write", body=GRADES)
def save_grades(class_id, data):
    klass = find_class(class_id)
    changed = grading.save_scores(klass, data["items"])
    alerts.check_grades(class_ids=[klass.id])
    return {"saved": changed}


@bp.get("/grades/classes/<int:class_id>/components")
@endpoint("Komposisi nilai satu kelas", "grades.read")
def components(class_id):
    return [serializers.component(item) for item in find_class(class_id).components]


@bp.put("/grades/classes/<int:class_id>/components")
@endpoint("Mengganti komposisi nilai. Total bobot harus 100%", "grades.write", body=COMPONENTS)
def save_components(class_id, data):
    klass = find_class(class_id)
    recalculated = grading.save_components(klass, data["items"])
    alerts.check_grades(class_ids=[klass.id])
    return {"items": [serializers.component(item) for item in klass.components], "recalculated": recalculated}


@bp.get("/grades/enrollments/<int:enrollment_id>/history")
@endpoint("Riwayat perubahan nilai satu peserta", "grades.read")
def history(enrollment_id):
    member = scope.get(scope.enrollments(current_user), Enrollment, enrollment_id, "Peserta tidak ditemukan.")
    rows = db.session.scalars(db.select(GradeHistory).where(GradeHistory.enrollment_id == member.id).order_by(GradeHistory.id.desc()).limit(200))
    return [{"item": row.item, "old": serializers.number(row.old_score), "new": serializers.number(row.new_score), "source": row.source,
             "by": row.user.full_name if row.user else "Sistem", "at": serializers.stamp(row.created_at)} for row in rows]


@bp.get("/imports/template/<any(nilai,presensi):kind>/<int:class_id>")
@endpoint("Berkas isian nilai atau presensi berisi peserta kelas", "grades.write")
def import_template(kind, class_id):
    klass = find_class(class_id)
    return download(gradebook.template(klass, kind), f"isian-{kind}-{klass.course.code}-{klass.code}.xlsx", MIME["xlsx"])


@bp.post("/imports/<any(nilai,presensi):kind>/<int:class_id>")
@endpoint("Memeriksa berkas nilai atau presensi satu kelas tanpa menyimpan (multipart, field file)", "grades.write", status=201)
def check_file(kind, class_id):
    item = gradebook.preview(request.files.get("file"), kind, find_class(class_id), current_user)
    return serializers.imported(item)


@bp.post("/imports/<int:import_id>/commit")
@endpoint("Menyimpan baris valid, menghitung ulang, dan membuat laporan", "grades.write")
def commit_file(import_id):
    item = scope.get(scope.imports(current_user), Import, import_id, "Berkas tidak ditemukan.")
    changed = gradebook.commit(item)
    return {**serializers.imported(item), "changed": changed}


@bp.get("/imports/<int:import_id>/report")
@endpoint("Mengunduh laporan hasil pemrosesan berkas", "reports.read", query={"format": Choice(("pdf", "xlsx"), required=True)})
def import_report(import_id, args):
    item = scope.get(scope.imports(current_user), Import, import_id, "Berkas tidak ditemukan.")
    if not item.report:
        raise NotFound("Berkas ini tidak memiliki laporan.")
    name = f"{item.report}.{args['format']}"
    audit.record("export", "unduh_laporan_berkas", name)
    return download(storage.locate("laporan", name).read_bytes(), name, MIME[args["format"]])


@bp.get("/attendance")
@endpoint("Rekap kehadiran sesuai cakupan peran", "attendance.read", query={"class_id": Int(), "risk_only": Bool(default=False)})
def recap(args):
    if args["class_id"]:
        ids, active = [find_class(args["class_id"]).id], False
    else:
        ids, active = scope.class_ids(current_user), True
    own = (current_user.student.id if current_user.student else 0) if current_user.role == "mahasiswa" else None
    rows = attendance.recap(class_ids=ids, student_id=own, active_only=active)
    if args["risk_only"]:
        rows = [row for row in rows if row["risk"]]
    rows.sort(key=lambda row: (row["percent"] is None, row["percent"] or 0, row["nim"]))
    return [serializers.presence(row) for row in rows]


@bp.get("/attendance/classes/<int:class_id>/meetings")
@endpoint("Daftar pertemuan satu kelas", "attendance.read")
def meetings(class_id):
    return [serializers.meeting(item) for item in find_class(class_id).meetings]


@bp.post("/attendance/classes/<int:class_id>/meetings")
@endpoint("Menambah pertemuan", "attendance.write", body=MEETING, status=201)
def create_meeting(class_id, data):
    return serializers.meeting(academic.save_meeting(find_class(class_id), data))


@bp.put("/attendance/meetings/<int:meeting_id>")
@endpoint("Mengubah pertemuan", "attendance.write", body=MEETING)
def update_meeting(meeting_id, data):
    item = find_meeting(meeting_id)
    academic.save_meeting(item.klass, data, item)
    alerts.check_attendance(class_ids=[item.class_id])
    return serializers.meeting(item)


@bp.delete("/attendance/meetings/<int:meeting_id>")
@endpoint("Menghapus pertemuan tanpa presensi", "attendance.write")
def delete_meeting(meeting_id):
    academic.delete_meeting(find_meeting(meeting_id))
    return {"message": "Pertemuan dihapus."}


@bp.get("/attendance/meetings/<int:meeting_id>")
@endpoint("Daftar hadir satu pertemuan beserta identitas peserta", "attendance.write")
def sheet(meeting_id):
    item = find_meeting(meeting_id)
    rows = db.session.execute(
        db.select(Enrollment, Attendance).join(Student, Student.id == Enrollment.student_id)
        .outerjoin(Attendance, db.and_(Attendance.enrollment_id == Enrollment.id, Attendance.meeting_id == item.id))
        .where(Enrollment.class_id == item.class_id).options(db.contains_eager(Enrollment.student).joinedload(Student.user)).order_by(Student.nim))
    return {**serializers.meeting(item), "class_label": item.klass.label, "items": [
        {"enrollment_id": member.id, "student_id": member.student_id, "nim": member.student.nim, "name": member.student.name,
         "entry_year": member.student.entry_year, "photo": serializers.photo(member.student.user), "status": mark.status if mark else None,
         "note": mark.note if mark else None, "arrived_at": f"{mark.arrived_at:%H:%M}" if mark and mark.arrived_at else None} for member, mark in rows]}


@bp.get("/attendance/meetings/<int:meeting_id>/export")
@endpoint("Mengunduh daftar hadir satu pertemuan", "attendance.write", query={"format": Choice(("pdf", "xlsx"), required=True)})
def export_sheet(meeting_id, args):
    item = find_meeting(meeting_id)
    audit.record("export", "export_daftar_hadir", f"{item.klass.label} pertemuan {item.number}")
    return download(reports.write(reports.attendance_sheet(item), args["format"]),
                    f"daftar-hadir-{item.klass.course.code}-{item.klass.code}-p{item.number}.{args['format']}", MIME[args["format"]])


@bp.put("/attendance/meetings/<int:meeting_id>/records")
@endpoint("Menyimpan presensi dan memeriksa batas kehadiran", "attendance.write", body=PRESENCE)
def save_sheet(meeting_id, data):
    tally = attendance.save_meeting(find_meeting(meeting_id), data["items"])
    return {"saved": len(data["items"]), "alerts": tally}
