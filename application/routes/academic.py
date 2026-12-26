"""Mata kuliah, semester, kelas, dan pendaftaran."""
from flask import Blueprint
from flask_login import current_user

from ..extensions import db
from ..models import Class, Course, Enrollment, Lecturer, Semester, Student
from ..repositories import scope
from ..services import academic
from ..utils.api import PAGE_QUERY, endpoint, paginate
from ..utils.validation import Bool, Date, Int, ListOf, Str
from . import serializers

bp = Blueprint("academic", __name__, url_prefix="/api")

CODE = Str(required=True, max=20, pattern=r"[A-Za-z0-9.\-]+", message="Hanya huruf, angka, titik, dan strip.")
COURSE = {"code": CODE, "name": Str(required=True, max=120), "credits": Int(required=True, min=1, max=6), "is_active": Bool(default=True)}
SEMESTER = {"code": Str(required=True, max=10), "name": Str(required=True, max=60), "start_date": Date(required=True),
            "end_date": Date(required=True), "is_active": Bool(default=False)}
CLASS = {"course_id": Int(required=True), "semester_id": Int(required=True), "lecturer_id": Int(required=True),
         "code": Str(required=True, max=10), "room": Str(max=40), "schedule": Str(max=60),
         "capacity": Int(min=1, max=500, default=40)}
ENROLL = {"class_id": Int(required=True), "items": ListOf({"student_id": Int(required=True)})}


def find_course(course_id):
    return scope.get(db.select(Course), Course, course_id, "Mata kuliah tidak ditemukan.")


def find_semester(semester_id):
    return scope.get(db.select(Semester), Semester, semester_id, "Semester tidak ditemukan.")


def find_class(class_id):
    return scope.get(scope.classes(current_user), Class, class_id, "Kelas tidak ditemukan.")


@bp.get("/courses")
@endpoint("Daftar mata kuliah", "courses.read", query={**PAGE_QUERY, "is_active": Bool()})
def courses(args):
    query = scope.search(db.select(Course), args["q"], Course.code, Course.name)
    if args["is_active"] is not None:
        query = query.where(Course.is_active.is_(args["is_active"]))
    return paginate(query, args, serializers.course, {"code": Course.code, "name": Course.name, "credits": Course.credits}, "code")


@bp.post("/courses")
@endpoint("Menambah mata kuliah", "courses.write", body=COURSE, status=201)
def create_course(data):
    return serializers.course(academic.save_course(data))


@bp.put("/courses/<int:course_id>")
@endpoint("Mengubah mata kuliah", "courses.write", body=COURSE)
def update_course(course_id, data):
    return serializers.course(academic.save_course(data, find_course(course_id)))


@bp.delete("/courses/<int:course_id>")
@endpoint("Menghapus mata kuliah yang belum punya kelas", "courses.write")
def delete_course(course_id):
    academic.delete_course(find_course(course_id))
    return {"message": "Mata kuliah dihapus."}


@bp.get("/semesters")
@endpoint("Daftar semester", "classes.read", query=PAGE_QUERY)
def semesters(args):
    query = scope.search(db.select(Semester), args["q"], Semester.code, Semester.name)
    return paginate(query, args, serializers.semester, {"code": Semester.code, "start_date": Semester.start_date}, "-start_date")


@bp.post("/semesters")
@endpoint("Menambah semester", "classes.write", body=SEMESTER, status=201)
def create_semester(data):
    return serializers.semester(academic.save_semester(data))


@bp.put("/semesters/<int:semester_id>")
@endpoint("Mengubah semester", "classes.write", body=SEMESTER)
def update_semester(semester_id, data):
    return serializers.semester(academic.save_semester(data, find_semester(semester_id)))


@bp.delete("/semesters/<int:semester_id>")
@endpoint("Menghapus semester kosong yang tidak aktif", "classes.write")
def delete_semester(semester_id):
    academic.delete_semester(find_semester(semester_id))
    return {"message": "Semester dihapus."}


@bp.get("/classes")
@endpoint("Daftar kelas sesuai cakupan peran", "classes.read", query={**PAGE_QUERY, "semester_id": Int(), "active": Bool()})
def classes(args):
    query = scope.classes(current_user).join(Course).join(Semester).join(Lecturer)
    query = scope.search(query, args["q"], Course.name, Course.code, Class.code, Lecturer.name)
    if args["semester_id"]:
        query = query.where(Class.semester_id == args["semester_id"])
    if args["active"] is not None:
        query = query.where(Semester.is_active.is_(args["active"]))
    query = query.options(db.contains_eager(Class.course), db.contains_eager(Class.semester), db.contains_eager(Class.lecturer),
                          db.selectinload(Class.enrollments))
    return paginate(query, args, serializers.klass, {"course": Course.name, "code": Class.code, "lecturer": Lecturer.name}, "course")


@bp.post("/classes")
@endpoint("Menambah kelas", "classes.write", body=CLASS, status=201)
def create_class(data):
    return serializers.klass(academic.save_class(data))


@bp.get("/classes/<int:class_id>")
@endpoint("Detail kelas", "classes.read")
def klass(class_id):
    return serializers.klass(find_class(class_id))


@bp.put("/classes/<int:class_id>")
@endpoint("Mengubah kelas", "classes.write", body=CLASS)
def update_class(class_id, data):
    item = academic.save_class(data, find_class(class_id))
    db.session.refresh(item)
    return serializers.klass(item)


@bp.delete("/classes/<int:class_id>")
@endpoint("Menghapus kelas kosong", "classes.write")
def delete_class(class_id):
    academic.delete_class(find_class(class_id))
    return {"message": "Kelas dihapus."}


@bp.get("/enrollments")
@endpoint("Daftar pendaftaran sesuai cakupan peran", "enrollments.read", query={**PAGE_QUERY, "class_id": Int()})
def enrollments(args):
    query = scope.search(scope.enrollments(current_user).join(Student), args["q"], Student.nim, Student.name)
    query = query.options(db.contains_eager(Enrollment.student).joinedload(Student.user))
    if args["class_id"]:
        query = query.where(Enrollment.class_id == args["class_id"])
    return paginate(query, args, lambda item: {
        "id": item.id, "class_id": item.class_id, "class_label": item.klass.label, "student_id": item.student_id,
        "nim": item.student.nim, "name": item.student.name, "entry_year": item.student.entry_year, "photo": serializers.photo(item.student.user), "program": item.student.program, "status": item.student.status,
    }, {"nim": Student.nim, "name": Student.name}, "nim")


@bp.get("/enrollments/candidates")
@endpoint("Mahasiswa aktif yang belum mengambil mata kuliah kelas ini", "enrollments.write",
          query={**PAGE_QUERY, "class_id": Int(required=True)})
def candidates(args):
    target = find_class(args["class_id"])
    taken = db.select(Enrollment.student_id).join(Class).where(Class.course_id == target.course_id, Class.semester_id == target.semester_id)
    query = db.select(Student).where(Student.status == "aktif", Student.id.not_in(taken))
    return paginate(scope.search(query, args["q"], Student.nim, Student.name), args, serializers.student, {"nim": Student.nim}, "nim")


@bp.post("/enrollments")
@endpoint("Mendaftarkan mahasiswa ke kelas", "enrollments.write", body=ENROLL, status=201)
def enroll(data):
    return {"enrolled": academic.enroll(find_class(data["class_id"]), [item["student_id"] for item in data["items"]])}


@bp.delete("/enrollments/<int:enrollment_id>")
@endpoint("Mengeluarkan peserta yang belum punya nilai dan presensi", "enrollments.write")
def unenroll(enrollment_id):
    academic.unenroll(scope.get(scope.enrollments(current_user), Enrollment, enrollment_id))
    return {"message": "Peserta dikeluarkan."}
