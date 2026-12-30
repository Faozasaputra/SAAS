"""Membaca nilai dan presensi dari berkas, lewat web dan lewat worker."""
import io
import os
import time

from openpyxl import Workbook, load_workbook
from pypdf import PdfReader

from application.extensions import db
from application.models import Alert, Attendance, Grade, GradeHistory, Import, Notification
from application.services import storage
from automation.jobs.files import file_import


def drop(name, text):
    path = storage.folder("masuk") / name
    path.write_bytes(text if isinstance(text, bytes) else text.encode())
    os.utime(path, (time.time() - 60,) * 2)
    return path


def workbook(*rows):
    book = Workbook()
    for row in rows:
        book.active.append(row)
    buffer = io.BytesIO()
    book.save(buffer)
    return buffer.getvalue()


def upload(client, url, content, name="nilai.xlsx"):
    return client.post(url, data={"file": (io.BytesIO(content), name)}, content_type="multipart/form-data")


def test_worker_membaca_berkas_menghitung_dan_membuat_laporan(world):
    """Alur soal ujian: berkas masuk, nilai akhir 20/40/40, huruf, lulus atau gagal, laporan jadi."""
    drop("nilai.csv", "Kode MK;Kelas;NIM;Nama;Tugas;UTS;UAS\nMK1;A;M1;Mahasiswa 1;80;70,5;90\nMK1;A;M2;Mahasiswa 2;40;30;50\nMK1;A;X9;Asing;1;1;1\n")
    assert file_import() == "1 berkas diproses, 0 berkas ditolak"
    grades = {grade.enrollment_id: grade for grade in db.session.scalars(db.select(Grade))}
    first, second = grades[world.members[0].id], grades[world.members[1].id]
    assert (float(first.final_score), first.letter, first.is_passed) == (80.2, "B", True)  # 16 + 28,2 + 36
    assert (float(second.final_score), second.letter, second.is_passed) == (40.0, "E", False)
    item = db.session.scalar(db.select(Import))
    assert (item.kind, item.status, item.valid_rows, len(item.errors)) == ("nilai", "committed", 2, 1)
    book = load_workbook(storage.folder("laporan") / f"{item.report}.xlsx")
    assert book.sheetnames == ["Laporan", "Ringkasan per kelas", "Baris yang dilewati"]
    lap_rows = list(book["Laporan"].values)
    m2_row = next(r for r in lap_rows if r[:6] == ("Mata Kuliah 1 A", "M2", "Mahasiswa 2", 40, 30, 50))
    assert str(m2_row[6]).startswith("=IF(COUNT(") and str(m2_row[7]).startswith("=IF(") and str(m2_row[8]).startswith("=IF(")
    ring_row = list(book["Ringkasan per kelas"].values)[4]
    assert str(ring_row[2]).startswith("=COUNTIF(") and str(ring_row[4]).startswith("=IFERROR(ROUND(AVERAGEIFS(")
    assert "Gagal" in PdfReader(storage.folder("laporan") / f"{item.report}.pdf").pages[0].extract_text()
    assert not list(storage.folder("masuk").iterdir()) and len(list(storage.folder("selesai").iterdir())) == 1
    receivers = set(db.session.scalars(db.select(Notification.user_id).where(Notification.source == "Berkas masuk")))
    assert receivers == {world.admin.id, world.lecturers[0].user_id}


def test_berkas_yang_sama_tidak_mengubah_apa_pun(world):
    text = "Kode MK,Kelas,NIM,Tugas,UTS,UAS\nMK1,A,M1,80,70,90\n"
    drop("satu.csv", text)
    file_import()
    before = db.session.scalar(db.select(db.func.count(GradeHistory.id)))
    drop("dua.csv", text)
    file_import()
    assert db.session.scalar(db.select(db.func.count(GradeHistory.id))) == before == 4


def test_sel_kosong_di_berkas_bukan_nol(world):
    drop("nilai.csv", "Kode MK,Kelas,NIM,Tugas,UTS,UAS\nMK1,A,M1,80,70,\n")
    file_import()
    assert db.session.scalar(db.select(Grade)) is None


def test_worker_membaca_presensi_dan_memberi_peringatan(world):
    lines = [f"MK1,A,{nim},{number},{state}" for number in (1, 2, 3, 4) for nim, state in (("M1", "hadir"), ("M2", "H" if number < 3 else "alpa"))]
    drop("presensi.csv", "Kode MK,Kelas,NIM,Pertemuan,Status\n" + "\n".join(lines))
    file_import()
    assert db.session.scalar(db.select(db.func.count(Attendance.id))) == 8
    alerts = db.session.scalars(db.select(Alert).where(Alert.rule == "kehadiran")).all()
    assert [(alert.student_id, alert.class_id) for alert in alerts] == [(world.students[1].id, world.classes[0].id)]
    emails = db.session.scalars(db.select(Notification.recipient).where(Notification.channel == "email")).all()
    assert emails == ["mhs2@example.com"]
    titles = db.session.scalars(db.select(Notification.title).where(Notification.source != "Berkas masuk")).all()
    assert titles and all("50%" in title for title in titles)  # Angka akhir berkas, bukan angka di tengah pemrosesan.
    drop("pulih.csv", "Kode MK,Kelas,NIM,Pertemuan,Status\nMK1,A,M2,3,hadir\nMK1,A,M2,4,hadir")
    file_import()
    recovery = db.session.scalar(db.select(Alert).where(Alert.priority == "recovery"))
    assert recovery.title.startswith("Pulih: Kehadiran") and "%" not in recovery.title


def test_berkas_rusak_dipindah_dan_tidak_menahan_yang_lain(world):
    drop("a.xlsx", b"bukan excel")
    drop("b.csv", "Nama,Umur\nx,1\n")
    drop("c.csv", "Kode MK,Kelas,NIM,Tugas,UTS,UAS\nMK1,A,M1,80,70,90\n")
    drop("catatan.docx", b"PK")
    assert file_import() == "1 berkas diproses, 2 berkas ditolak"
    assert len(list(storage.folder("gagal").iterdir())) >= 2
    (storage.folder("masuk") / "catatan.docx").unlink()


def test_unggah_di_halaman_kelas_dua_langkah(api, world):
    client, url = api("dosen1"), f"/api/imports/nilai/{world.classes[0].id}"
    content = workbook(("NIM", "Tugas", "UTS", "UAS"), ("M1", 80, 70, 90), ("M2", 101, 70, 90), ("M3", 80, 70, 90))
    checked = upload(client, url, content).get_json()["data"]
    assert (checked["valid_rows"], [error["row"] for error in checked["errors"]]) == (1, [3, 4])
    assert db.session.scalar(db.select(Grade)) is None
    assert client.post(f"/api/imports/{checked['id']}/commit").get_json()["data"]["changed"] == 3
    assert client.post(f"/api/imports/{checked['id']}/commit").status_code == 409
    assert client.get(f"/api/imports/{checked['id']}/report?format=pdf").data.startswith(b"%PDF")
    other = api("dosen2")
    assert other.get(f"/api/imports/{checked['id']}/report?format=pdf").status_code == 404
    assert upload(other, url, content).status_code == 404
    assert upload(api("mhs1"), url, content).status_code == 403


def test_berkas_kelas_lain_ditolak_per_baris(api, world):
    content = workbook(("Kode MK", "Kelas", "NIM", "UTS"), ("MK2", "A", "M3", 80))
    result = upload(api("dosen1"), f"/api/imports/nilai/{world.classes[0].id}", content).get_json()["data"]
    assert result["status"] == "rejected" and "kelas lain" in result["errors"][0]["fields"]["baris"]


def test_isian_presensi_bisa_langsung_diunggah(api, world):
    client = api("dosen1")
    content = client.get(f"/api/imports/template/presensi/{world.classes[0].id}").data
    checked = upload(client, f"/api/imports/presensi/{world.classes[0].id}", content).get_json()["data"]
    assert (checked["valid_rows"], checked["errors"]) == (8, [])
    assert upload(client, f"/api/imports/nilai/{world.classes[0].id}", content).status_code == 422


def test_admin_menaruh_berkas_dari_web(api, world):
    client = api("admin")
    content = workbook(("Kode MK", "Kelas", "NIM", "Tugas", "UTS", "UAS"), ("MK1", "A", "M1", 80, 70, 90))
    assert upload(client, "/api/automation/files", b"x", "virus.exe").status_code == 422
    result = upload(client, "/api/automation/files", content, "../../nilai.xlsx").get_json()["data"]
    assert result == {"filename": "nilai.xlsx", "rows": 1}
    assert client.get("/api/automation/files").get_json()["meta"]["waiting"] == ["nilai.xlsx"]
    file_import()
    db.session.commit()
    rows = client.get("/api/automation/files").get_json()["data"]
    assert rows[0]["class_label"] == "Mata Kuliah 1 A" and rows[0]["report"]
    assert upload(api("dosen1"), "/api/automation/files", content).status_code == 403
