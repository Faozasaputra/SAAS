"""CRUD, aturan bisnis, nilai, presensi, import, dan laporan."""
import io
from datetime import timedelta

from openpyxl import Workbook, load_workbook
from pypdf import PdfReader

from application.extensions import db
from application.models import Enrollment, Grade, Semester, Student
from application.services import exporting
from application.services.imports import COLUMNS
from application.utils.clock import today

STUDENT = {"nim": "N100", "name": "Baru", "email": "baru@example.com", "phone": "0812", "program": "Informatika", "entry_year": 2025, "status": "aktif"}


def test_crud_mahasiswa(api):
    client = api("admin")
    created = client.post("/api/students", STUDENT)
    assert created.status_code == 201
    url = f"/api/students/{created.get_json()['data']['id']}"
    assert client.put(url, {**STUDENT, "name": "Diubah"}).get_json()["data"]["name"] == "Diubah"
    assert client.get("/api/students?q=Diubah").get_json()["meta"]["total"] == 1
    assert client.delete(url).status_code == 200
    assert client.get(url).status_code == 404


def test_nim_ganda_ditolak(api):
    response = api("admin").post("/api/students", {**STUDENT, "nim": "M1"})
    assert response.status_code == 422 and "nim" in response.get_json()["error"]["fields"]


def test_data_dengan_riwayat_tidak_bisa_dihapus(api, world):
    client = api("admin")
    for url in (f"/api/students/{world.students[0].id}", f"/api/lecturers/{world.lecturers[0].id}", f"/api/courses/{world.courses[0].id}",
                f"/api/classes/{world.classes[0].id}", f"/api/semesters/{world.semester.id}"):
        assert client.delete(url).status_code == 409, url


def test_crud_dosen_mata_kuliah_semester_kelas(api):
    client = api("admin")
    lecturer = client.post("/api/lecturers", {"nidn": "D9", "name": "Dosen 9", "program": "Informatika"}).get_json()["data"]
    course = client.post("/api/courses", {"code": "MK9", "name": "Baru", "credits": 2}).get_json()["data"]
    semester = client.post("/api/semesters", {"code": "S2", "name": "Semester 2", "start_date": "2030-01-01", "end_date": "2030-06-01"}).get_json()["data"]
    body = {"course_id": course["id"], "semester_id": semester["id"], "lecturer_id": lecturer["id"], "code": "A", "capacity": 10}
    klass = client.post("/api/classes", body)
    assert klass.status_code == 201
    assert client.post("/api/classes", body).status_code == 422
    for url in (f"/api/classes/{klass.get_json()['data']['id']}", f"/api/courses/{course['id']}", f"/api/lecturers/{lecturer['id']}", f"/api/semesters/{semester['id']}"):
        assert client.delete(url).status_code == 200, url


def test_hanya_satu_semester_aktif(api):
    client = api("admin")
    client.post("/api/semesters", {"code": "S2", "name": "Semester 2", "start_date": "2030-01-01", "end_date": "2030-06-01", "is_active": True})
    assert db.session.scalars(db.select(Semester.code).where(Semester.is_active.is_(True))).all() == ["S2"]


def test_pendaftaran_menjaga_kapasitas_dan_duplikasi(api, world):
    client, class_id = api("admin"), world.classes[0].id
    enroll = lambda *ids: client.post("/api/enrollments", {"class_id": class_id, "items": [{"student_id": i} for i in ids]})
    assert enroll(world.students[0].id).status_code == 409
    assert enroll(world.students[2].id).status_code == 201
    extra = client.post("/api/students", STUDENT).get_json()["data"]["id"]
    assert enroll(extra).status_code == 409  # Kapasitas 3 sudah penuh.


def test_mahasiswa_tidak_aktif_tidak_bisa_didaftarkan(api, world):
    client = api("admin")
    extra = client.post("/api/students", {**STUDENT, "status": "cuti"}).get_json()["data"]["id"]
    assert client.post("/api/enrollments", {"class_id": world.classes[0].id, "items": [{"student_id": extra}]}).status_code == 422


def _save_grades(client, world, *scores):
    item = {"enrollment_id": world.members[0].id, "scores": [{"component_id": component.id, "score": score}
                                                            for component, score in zip(world.classes[0].components, scores)]}
    return client.put(f"/api/grades/classes/{world.classes[0].id}", {"items": [item]})


def test_nilai_dihitung_otomatis(api, world):
    assert _save_grades(api("dosen1"), world, 80, 70, 90).status_code == 200
    grade = db.session.scalar(db.select(Grade))
    assert (float(grade.final_score), grade.letter, grade.is_passed) == (80.0, "B", True)


def test_bobot_bawaan_hanya_untuk_kelas_baru(api, world):
    _save_grades(api("dosen1"), world, 80, 70, 90)
    client = api("admin")
    items = [{"key": "grade.weight_assignment", "value": "0"}, {"key": "grade.weight_midterm", "value": "30"}, {"key": "grade.weight_final", "value": "70"}]
    assert client.put("/api/settings", {"items": items}).status_code == 200
    assert float(db.session.scalar(db.select(Grade.final_score))) == 80.0
    body = {"course_id": world.courses[0].id, "semester_id": world.semester.id, "lecturer_id": world.lecturers[0].id, "code": "Z", "capacity": 5}
    created = client.post("/api/classes", body).get_json()["data"]["id"]
    rows = client.get(f"/api/grades/classes/{created}/components").get_json()["data"]
    assert [(row["name"], row["weight"]) for row in rows] == [("UTS", 30.0), ("UAS", 70.0)]


def test_kategori_baru_tidak_mengubah_semester_tertutup(api, world):
    _save_grades(api("dosen1"), world, 80, 70, 90)
    client = api("admin")
    client.post("/api/semesters", {"code": "S2", "name": "Semester 2", "start_date": "2030-01-01", "end_date": "2030-06-01", "is_active": True})
    items = [{"letter": "A", "min_score": 60, "is_passing": True}, {"letter": "E", "min_score": 0, "is_passing": False}]
    assert client.put("/api/settings/grade-scales", {"items": items}).get_json()["data"]["recalculated"] == 0
    assert db.session.scalar(db.select(Grade.letter)) == "B"


def test_nilai_di_luar_rentang_ditolak(api, world):
    assert _save_grades(api("dosen1"), world, 101, 70, 90).status_code == 422
    assert _save_grades(api("dosen1"), world, -1, 70, 90).status_code == 422


def _presence(client, world, meeting, *statuses):
    items = [{"enrollment_id": member.id, "status": status} for member, status in zip(world.members[:2], statuses)]
    return client.put(f"/api/attendance/meetings/{world.meetings[meeting].id}/records", {"items": items})


def test_presensi_dan_rekap(api, world):
    client = api("dosen1")
    for meeting, statuses in enumerate((("hadir", "alpa"), ("hadir", "hadir"), ("hadir", "izin"), ("alpa", "hadir"))):
        assert _presence(client, world, meeting, *statuses).status_code == 200
    rows = {row["nim"]: row for row in client.get(f"/api/attendance?class_id={world.classes[0].id}").get_json()["data"]}
    assert (rows["M1"]["percent"], rows["M1"]["risk"]) == (75.0, None)
    assert (rows["M2"]["percent"], rows["M2"]["risk"]) == (50.0, "warning")


def test_izin_bisa_dihitung_hadir_lewat_pengaturan(api, world):
    _presence(api("dosen1"), world, 0, "izin", "hadir")
    api("admin").put("/api/settings", {"items": [{"key": "attendance.count_excused", "value": "true"}]})
    rows = api("dosen1").get(f"/api/attendance?class_id={world.classes[0].id}").get_json()["data"]
    assert {row["percent"] for row in rows} == {100.0}


def test_presensi_masa_depan_dan_pertemuan_batal(api, world):
    client, url = api("dosen1"), f"/api/attendance/classes/{world.classes[0].id}/meetings"
    future = client.post(url, {"number": 9, "date": (today() + timedelta(days=3)).isoformat()}).get_json()["data"]
    items = {"items": [{"enrollment_id": world.members[0].id, "status": "hadir"}]}
    assert client.put(f"/api/attendance/meetings/{future['id']}/records", items).status_code == 400
    _presence(client, world, 0, "alpa", "hadir")
    meeting = world.meetings[0]
    body = {"number": 1, "date": meeting.date.isoformat(), "status": "batal"}
    assert client.put(f"/api/attendance/meetings/{meeting.id}", body).status_code == 200
    assert {row["held"] for row in client.get(f"/api/attendance?class_id={world.classes[0].id}").get_json()["data"]} == {0}


def _workbook(*rows, columns=tuple(COLUMNS)):
    book = Workbook()
    book.active.append(list(columns))
    for row in rows:
        book.active.append(list(row))
    buffer = io.BytesIO()
    book.save(buffer)
    buffer.seek(0)
    return buffer


def _upload(client, buffer, name="data.xlsx"):
    return client.post("/api/students/import", data={"file": (buffer, name)}, content_type="multipart/form-data")


def test_import_dua_langkah(api):
    client = api("admin")
    book = _workbook(("0012", "Valid", "valid@example.com", "", "Informatika", 2024, "Aktif"), ("M1", "Ganda", "", "", "Informatika", 2024, ""),
                     ("0013", "", "bukan-email", "", "Informatika", "abc", ""), ("0012", "Ganda berkas", "", "", "Informatika", 2024, ""))
    result = _upload(client, book).get_json()["data"]
    assert (result["total_rows"], result["valid_rows"]) == (4, 1)
    assert [error["row"] for error in result["errors"]] == [3, 4, 5]
    assert db.session.scalar(db.select(db.func.count(Student.id))) == 3
    url = f"/api/students/import/{result['id']}/commit"
    assert client.post(url).get_json()["data"]["saved"] == 1
    assert db.session.scalar(db.select(Student.name).where(Student.nim == "0012")) == "Valid"  # Nol di depan tetap ada.
    assert client.post(url).status_code == 409


def test_import_menolak_berkas_palsu(api):
    client = api("admin")
    assert _upload(client, io.BytesIO(b"<html></html>")).status_code == 422
    assert _upload(client, io.BytesIO(b"MZ"), "virus.exe").status_code == 422
    assert _upload(client, _workbook(("1",), columns=("NIM",))).status_code == 422
    assert _upload(client, io.BytesIO(b"0" * (6 * 1024 * 1024))).status_code == 422
    assert _upload(client, io.BytesIO(b"0" * (12 * 1024 * 1024))).status_code == 413


def test_template_import_diterima_kembali(api):
    client = api("admin")
    template = client.get("/api/students/import/template").data
    assert _upload(client, io.BytesIO(template)).get_json()["data"]["valid_rows"] == 1


def test_semua_laporan_bisa_dibuka(api, world):
    _save_grades(api("dosen1"), world, 80, 70, 90)
    client = api("admin")
    for kind in ("mahasiswa", "dosen", "nilai", "presensi", "alert", "otomatisasi"):
        sheet = load_workbook(io.BytesIO(client.get(f"/api/reports/{kind}?format=xlsx").data)).active
        assert sheet["A1"].value.startswith("Laporan")
        pdf = PdfReader(io.BytesIO(client.get(f"/api/reports/{kind}?format=pdf").data))
        assert "Laporan" in pdf.pages[0].extract_text()
    rows = list(load_workbook(io.BytesIO(client.get("/api/reports/nilai?format=xlsx").data)).active.values)
    m1_row = next(r for r in rows if r[:6] == ("Mata Kuliah 1 A", "M1", "Mahasiswa 1", 80, 70, 90))
    assert str(m1_row[6]).startswith("=IF(COUNT(") and str(m1_row[7]).startswith("=IF(") and str(m1_row[8]).startswith("=IF(")


def test_export_mencegah_formula_excel():
    content = exporting.to_xlsx({"title": "T", "subtitle": "", "columns": ["Nama"], "rows": [["=HYPERLINK(\"x\")"]]}, "Kampus")
    assert load_workbook(io.BytesIO(content)).active["A5"].value == "'=HYPERLINK(\"x\")"


def test_akun_mahasiswa_terhubung(api):
    client = api("admin")
    student_id = client.post("/api/students", STUDENT).get_json()["data"]["id"]
    account = client.post(f"/api/students/{student_id}/account").get_json()["data"]
    assert account["username"] == "N100" and account["temporary_password"]
    assert client.post(f"/api/students/{student_id}/account").status_code == 409


def test_peserta_dengan_nilai_tidak_bisa_dikeluarkan(api, world):
    client = api("admin")
    _save_grades(client, world, 80, 70, 90)
    assert client.delete(f"/api/enrollments/{world.members[0].id}").status_code == 409
    assert client.delete(f"/api/enrollments/{world.members[1].id}").status_code == 200
    assert db.session.scalar(db.select(db.func.count(Enrollment.id))) == 2


def test_dashboard_memakai_data_aktual(api, world):
    _presence(api("dosen1"), world, 0, "hadir", "alpa")
    data = api("admin").get("/api/dashboard").get_json()["data"]
    assert data["counts"] == {"classes": 2, "students": 3, "lecturers": 2, "courses": 2}
    lecturer = api("dosen1").get("/api/dashboard").get_json()["data"]
    assert lecturer["counts"] == {"classes": 1, "students": 2, "courses": 1, "review": 0, "unfinished": 3}
    assert data["attendance"]["average"] == 50.0 and data["attendance"]["at_risk"] == 1
    student = api("mhs1").get("/api/dashboard").get_json()["data"]
    assert student["attendance"]["average"] == 100.0 and "activities" not in student
