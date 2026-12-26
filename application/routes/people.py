from flask import Blueprint, request
from flask_login import current_user

from ..extensions import db
from ..models import Class, Enrollment, Import, Lecturer, Semester, Student
from ..models.people import LECTURER_STATUS, STUDENT_STATUS
from ..repositories import scope
from ..services import academic, attendance, exporting, grading, imports, reports
from ..utils.api import MIME, PAGE_QUERY, download, endpoint, paginate
from ..utils.validation import Choice, Int, Str
from . import serializers

bp = Blueprint("people", __name__, url_prefix="/api")

LECTURER = {
    "nidn": Str(required=True, max=20, pattern=r"[A-Za-z0-9.\-]+", message="Hanya huruf, angka, titik, dan strip."),
    "name": Str(required=True, max=120), "email": Str(max=120, email=True),
    "phone": Str(max=20, pattern=r"[0-9+\-\s()]+", message="Nomor telepon tidak valid."),
    "program": Str(required=True, max=80), "status": Choice(LECTURER_STATUS, default="aktif"),
}
STUDENT_FILTER = {**PAGE_QUERY, "status": Choice(STUDENT_STATUS), "program": Str(max=80), "entry_year": Int(min=1980, max=2100)}
LECTURER_FILTER = {**PAGE_QUERY, "status": Choice(LECTURER_STATUS)}


def find_student(student_id):
    return scope.get(scope.students(current_user), Student, student_id, "Mahasiswa tidak ditemukan.")


def find_lecturer(lecturer_id):
    return scope.get(db.select(Lecturer), Lecturer, lecturer_id, "Dosen tidak ditemukan.")


@bp.get("/students")
@endpoint("Daftar mahasiswa", "students.read", query=STUDENT_FILTER)
def students(args):
    query = scope.search(scope.students(current_user).options(db.joinedload(Student.user)), args["q"], Student.nim, Student.name, Student.email)
    for name in ("status", "program", "entry_year"):
        if args[name]:
            query = query.where(getattr(Student, name) == args[name])
    return paginate(query, args, serializers.student,
                    {"nim": Student.nim, "name": Student.name, "entry_year": Student.entry_year, "program": Student.program}, "nim")


@bp.get("/students/programs")
@endpoint("Daftar program studi untuk filter", "students.read")
def programs():
    ids = scope.students(current_user).with_only_columns(Student.id)
    return db.session.scalars(db.select(Student.program).where(Student.id.in_(ids)).distinct().order_by(Student.program)).all()


@bp.post("/students")
@endpoint("Menambah mahasiswa", "students.write", body=imports.STUDENT_SCHEMA, status=201)
def create_student(data):
    return serializers.student(academic.save_student(data))


@bp.get("/students/<int:student_id>")
@endpoint("Detail mahasiswa beserta kelas, nilai, dan kehadiran", "students.read")
def student(student_id):
    item = find_student(student_id)
    enrollments = db.session.scalars(scope.enrollments(current_user).where(Enrollment.student_id == item.id)
                                     .join(Class).join(Semester).order_by(Semester.start_date.desc(), Enrollment.id)).all()
    presence = {row["enrollment_id"]: row for row in attendance.recap(student_id=item.id)}
    _, details = grading.rows(enrollments)
    return {**serializers.student(item), "classes": [
        {**serializers.grade(enrollment, detail), **{key: presence[enrollment.id][key] for key in ("percent", "risk", "zone", "held", "present")}}
        for enrollment, detail in details]}


@bp.put("/students/<int:student_id>")
@endpoint("Mengubah mahasiswa", "students.write", body=imports.STUDENT_SCHEMA)
def update_student(student_id, data):
    return serializers.student(academic.save_student(data, find_student(student_id)))


@bp.delete("/students/<int:student_id>")
@endpoint("Menghapus mahasiswa yang belum punya riwayat kelas", "students.write")
def delete_student(student_id):
    academic.delete_student(find_student(student_id))
    return {"message": "Mahasiswa dihapus."}


@bp.post("/students/<int:student_id>/account")
@endpoint("Membuat akun login mahasiswa", "users.manage", status=201)
def student_account(student_id):
    user, password = academic.create_account(find_student(student_id))
    return {"username": user.username, "temporary_password": password}


@bp.get("/students/export")
@endpoint("Export mahasiswa ke Excel", "students.export")
def export_students():
    content, filename = reports.export("mahasiswa", "xlsx", current_user, {})
    return download(content, filename, MIME["xlsx"])


@bp.get("/students/import/template")
@endpoint("Template Excel untuk import", "students.import")
def import_template():
    example = ["230001", "Nama Mahasiswa", "nama@example.com", "081200000000", "Informatika", 2023, "aktif"]
    return download(exporting.sheet("Mahasiswa", list(imports.COLUMNS), [example]), "template-mahasiswa.xlsx", MIME["xlsx"])


@bp.post("/students/import")
@endpoint("Memeriksa berkas import tanpa menyimpan mahasiswa (multipart, field file)", "students.import", status=201)
def check_import():
    item = imports.check(request.files.get("file"))
    return {"id": item.id, "filename": item.filename, "status": item.status, "total_rows": item.total_rows,
            "valid_rows": item.valid_rows, "errors": item.errors[:100], "preview": item.rows[:10]}


@bp.post("/students/import/<int:import_id>/commit")
@endpoint("Menyimpan baris valid dari import yang sudah diperiksa", "students.import")
def commit_import(import_id):
    return {"saved": imports.commit(scope.get(db.select(Import).where(Import.kind == "mahasiswa"), Import, import_id))}


@bp.get("/lecturers")
@endpoint("Daftar dosen", "lecturers.read", query=LECTURER_FILTER)
def lecturers(args):
    query = scope.search(db.select(Lecturer).options(db.joinedload(Lecturer.user)), args["q"], Lecturer.nidn, Lecturer.name, Lecturer.email)
    if args["status"]:
        query = query.where(Lecturer.status == args["status"])
    return paginate(query, args, serializers.lecturer, {"nidn": Lecturer.nidn, "name": Lecturer.name, "program": Lecturer.program}, "name")


@bp.post("/lecturers")
@endpoint("Menambah dosen", "lecturers.write", body=LECTURER, status=201)
def create_lecturer(data):
    return serializers.lecturer(academic.save_lecturer(data))


@bp.get("/lecturers/<int:lecturer_id>")
@endpoint("Detail dosen beserta kelas yang diampu", "lecturers.read")
def lecturer(lecturer_id):
    item = find_lecturer(lecturer_id)
    classes = db.session.scalars(db.select(Class).join(Semester).where(Class.lecturer_id == item.id)
                                 .order_by(Semester.start_date.desc(), Class.id)).all()
    return {**serializers.lecturer(item), "classes": [serializers.klass(klass) for klass in classes]}


@bp.put("/lecturers/<int:lecturer_id>")
@endpoint("Mengubah dosen", "lecturers.write", body=LECTURER)
def update_lecturer(lecturer_id, data):
    return serializers.lecturer(academic.save_lecturer(data, find_lecturer(lecturer_id)))


@bp.delete("/lecturers/<int:lecturer_id>")
@endpoint("Menghapus dosen yang tidak mengampu kelas", "lecturers.write")
def delete_lecturer(lecturer_id):
    academic.delete_lecturer(find_lecturer(lecturer_id))
    return {"message": "Dosen dihapus."}


@bp.post("/lecturers/<int:lecturer_id>/account")
@endpoint("Membuat akun login dosen", "users.manage", status=201)
def lecturer_account(lecturer_id):
    user, password = academic.create_account(find_lecturer(lecturer_id))
    return {"username": user.username, "temporary_password": password}
