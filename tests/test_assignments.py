"""Komposisi nilai, tugas, pengumpulan, penilaian, dan riwayat."""
import io
from datetime import timedelta

import pytest

from application.extensions import db
from application.models import Alert, Assignment, Grade, GradeHistory, Meeting, Notification
from application.services import assignments, storage
from application.utils.clock import now, today


def compose(client, klass, *parts):
    return client.put(f"/api/grades/classes/{klass.id}/components", {"items": [
        {"id": row[3] if len(row) > 3 else None, "name": row[0], "kind": row[1], "weight": row[2]} for row in parts]})


def components(client, klass):
    return {row["name"]: row for row in client.get(f"/api/grades/classes/{klass.id}/components").get_json()["data"]}


def create(client, meeting, title="Tugas", component=None, weight=0, status="aktif", due=None, **extra):
    body = {"meeting_id": meeting.id, "title": title, "kind": "tugas", "component_id": component, "weight": weight, "status": status,
            "due_at": (due or now() + timedelta(days=3)).isoformat(), **extra}
    return client.post("/api/assignments", body)


def put_scores(client, klass, member, **scores):
    known = components(client, klass)
    return client.put(f"/api/grades/classes/{klass.id}", {"items": [{"enrollment_id": member.id, "scores": [
        {"component_id": known[name]["id"], "score": value} for name, value in scores.items()]}]})


def grade_of(client, member):
    return next(row for row in client.get("/api/grades").get_json()["data"] if row["enrollment_id"] == member.id)


def submit(client, assignment_id, **form):
    return client.post(f"/api/assignments/{assignment_id}/submission", data=form or {"answer": "Jawaban"}, content_type="multipart/form-data")


@pytest.fixture
def course_a(api, world):
    """Mata Kuliah A: tugas pertemuan 1, 2, 3 berbobot 10, 15, 15. UTS 25. UAS 35."""
    client, klass = api("dosen1"), world.classes[0]
    assert compose(client, klass, ("Tugas", "tugas", 40), ("UTS", "uts", 25), ("UAS", "uas", 35)).status_code == 200
    part = components(client, klass)["Tugas"]["id"]
    ids = [create(client, meeting, f"Tugas {i}", part, weight).get_json()["data"]["id"]
           for i, (meeting, weight) in enumerate(zip(world.meetings, (10, 15, 15)), 1)]
    return client, klass, ids


@pytest.mark.parametrize("weights", [(40, 25, 34), (40, 25, 36), (100, 0, 0)])
def test_total_bobot_harus_seratus(api, world, weights):
    parts = [(name, "lainnya", weight) for name, weight in zip("ABC", weights)]
    assert compose(api("dosen1"), world.classes[0], *parts).status_code == 422


def test_setiap_kelas_punya_komposisi_sendiri(api, world):
    assert compose(api("dosen1"), world.classes[0], ("Proyek", "lainnya", 60), ("UAS", "uas", 40)).status_code == 200
    assert set(components(api("dosen1"), world.classes[0])) == {"Proyek", "UAS"}
    assert set(components(api("dosen2"), world.classes[1])) == {"Tugas", "UTS", "UAS"}
    assert compose(api("dosen1"), world.classes[1], ("UAS", "uas", 100)).status_code == 404


def test_nilai_akhir_dari_tugas_per_pertemuan(course_a, world):
    client, klass, ids = course_a
    member = world.members[0]
    for assignment_id, score in zip(ids, (80, 90, 70)):
        assert client.put(f"/api/assignments/{assignment_id}/scores", {"items": [{"enrollment_id": member.id, "score": score, "feedback": "Baik"}]}).status_code == 200
    put_scores(client, klass, member, UTS=75)
    row = grade_of(client, member)
    assert (row["final_score"], row["missing"], row["assessed"]) == (None, ["UAS"], 65.0)
    put_scores(client, klass, member, UAS=85)
    # 80x10% + 90x15% + 70x15% + 75x25% + 85x35% = 80,5
    assert grade_of(client, member)["final_score"] == 80.5


def test_nilai_belum_ada_tidak_dianggap_nol(course_a, world):
    client, klass, ids = course_a
    member = world.members[0]
    put_scores(client, klass, member, UTS=100, UAS=100)
    client.put(f"/api/assignments/{ids[0]}/scores", {"items": [{"enrollment_id": member.id, "score": 100}]})
    row = grade_of(client, member)
    assert row["final_score"] is None and row["is_passed"] is None and row["missing"] == ["Tugas"]
    assert db.session.scalar(db.select(Alert.id).where(Alert.rule == "nilai")) is None
    for assignment_id in ids[1:]:
        client.put(f"/api/assignments/{assignment_id}/scores", {"items": [{"enrollment_id": member.id, "score": 0}]})
    assert grade_of(client, member)["final_score"] == 70.0  # Nol yang diketik dosen tetap dihitung sebagai nol.


def test_komponen_dari_tugas_tidak_bisa_diisi_ganda(course_a, world):
    client, klass, _ = course_a
    assert put_scores(client, klass, world.members[0], Tugas=90).status_code == 409


def test_komponen_bernilai_manual_menolak_tugas_baru(api, world):
    client, klass = api("dosen1"), world.classes[0]
    put_scores(client, klass, world.members[0], Tugas=90)
    response = create(client, world.meetings[0], component=components(client, klass)["Tugas"]["id"], weight=10)
    assert response.status_code == 409 and "dua kali" in response.get_json()["error"]["message"]


def test_bobot_tugas_tidak_melebihi_komponen(course_a, world):
    client, klass, ids = course_a
    part = components(client, klass)
    assert create(client, world.meetings[3], component=part["Tugas"]["id"], weight=1).status_code == 422
    assert create(client, world.meetings[3], component=part["Tugas"]["id"], weight=0).status_code == 422
    assert create(client, world.meetings[3], weight=5).status_code == 422
    smaller = [("Tugas", "tugas", 30, part["Tugas"]["id"]), ("UTS", "uts", 35, part["UTS"]["id"]), ("UAS", "uas", 35, part["UAS"]["id"])]
    assert compose(client, klass, *smaller).status_code == 422


def test_ubah_bobot_menghitung_ulang_dan_mencatat_riwayat(api, world):
    client, klass, member = api("dosen1"), world.classes[0], world.members[0]
    put_scores(client, klass, member, Tugas=100, UTS=50, UAS=50)
    assert grade_of(client, member)["final_score"] == 60.0
    part = components(client, klass)
    compose(client, klass, ("Tugas", "tugas", 50, part["Tugas"]["id"]), ("UTS", "uts", 25, part["UTS"]["id"]), ("UAS", "uas", 25, part["UAS"]["id"]))
    assert grade_of(client, member)["final_score"] == 75.0
    rows = client.get(f"/api/grades/enrollments/{member.id}/history").get_json()["data"]
    assert (rows[0]["item"], rows[0]["old"], rows[0]["new"], rows[0]["source"], rows[0]["by"]) == ("Nilai akhir", 60.0, 75.0, "komposisi", "Dosen 1")
    before = db.session.scalar(db.select(db.func.count(GradeHistory.id)))
    put_scores(client, klass, member, UTS=50)
    assert db.session.scalar(db.select(db.func.count(GradeHistory.id))) == before  # Nilai yang sama tidak dicatat lagi.


def test_mengosongkan_nilai_membuat_nilai_akhir_belum_lengkap(api, world):
    client, klass, member = api("dosen1"), world.classes[0], world.members[0]
    put_scores(client, klass, member, Tugas=80, UTS=80, UAS=80)
    put_scores(client, klass, member, UTS=None)
    assert grade_of(client, member)["final_score"] is None


def test_komponen_bernilai_tidak_bisa_dihapus(api, world):
    client, klass = api("dosen1"), world.classes[0]
    put_scores(client, klass, world.members[0], UTS=80)
    assert compose(client, klass, ("Proyek", "lainnya", 100)).status_code == 409


def test_nama_komponen_bisa_ditukar(api, world):
    client, klass = api("dosen1"), world.classes[0]
    part = components(client, klass)
    assert compose(client, klass, ("Tugas", "tugas", 20, part["Tugas"]["id"]), ("UAS", "uas", 40, part["UTS"]["id"]), ("UTS", "uts", 40, part["UAS"]["id"])).status_code == 200


def test_tugas_berbeda_untuk_setiap_pertemuan(api, world):
    client = api("dosen1")
    for meeting, title in zip(world.meetings, ("Esai", "Kuis", "Proyek")):
        create(client, meeting, title)
    create(client, world.meetings[0], "Latihan")
    rows = client.get(f"/api/assignments?class_id={world.classes[0].id}").get_json()["data"]
    assert sorted((row["meeting_number"], row["title"]) for row in rows) == [(1, "Esai"), (1, "Latihan"), (2, "Kuis"), (3, "Proyek")]
    assert api("dosen2").get("/api/assignments").get_json()["data"] == []


def test_mahasiswa_menerima_notifikasi_dan_tidak_melihat_draf(api, world):
    client = api("dosen1")
    draft = create(client, world.meetings[0], "Rahasia", status="draf").get_json()["data"]["id"]
    published = create(client, world.meetings[0], "Terbit").get_json()["data"]["id"]
    student = api("mhs1")
    assert [row["id"] for row in student.get("/api/assignments").get_json()["data"]] == [published]
    assert student.get(f"/api/assignments/{draft}").status_code == 404
    titles = [row["title"] for row in student.get("/api/notifications?category=tugas").get_json()["data"]]
    assert titles == ["Tugas baru: Terbit"]
    assert api("mhs3").get(f"/api/assignments/{published}").status_code == 404  # Bukan peserta kelas ini.


def test_kumpulkan_nilai_dan_umpan_balik(api, world):
    client, student = api("dosen1"), api("mhs1")
    assignment_id = create(client, world.meetings[0]).get_json()["data"]["id"]
    assert submit(student, assignment_id, answer="").status_code == 422
    assert submit(student, assignment_id, link="javascript:alert(1)").status_code == 422
    assert submit(student, assignment_id, link="https://example.com/hasil").status_code == 201
    assert client.get("/api/dashboard").get_json()["data"]["counts"]["review"] == 1
    client.put(f"/api/assignments/{assignment_id}/scores", {"items": [{"enrollment_id": world.members[0].id, "score": 88, "feedback": "Rapi"}]})
    result = student.get(f"/api/assignments/{assignment_id}").get_json()["data"]["submission"]
    assert (result["score"], result["feedback"], result["late"]) == (88.0, "Rapi", False)
    assert submit(student, assignment_id, answer="Ganti").status_code == 409
    assert client.get("/api/dashboard").get_json()["data"]["counts"]["review"] == 0


def test_mahasiswa_tidak_melihat_pengumpulan_orang_lain(api, world):
    client = api("dosen1")
    assignment_id = create(client, world.meetings[0]).get_json()["data"]["id"]
    row = submit(api("mhs1"), assignment_id, answer="Milik satu", file=(io.BytesIO(b"%PDF-1.4 isi"), "tugas.pdf")).get_json()["data"]
    other = api("mhs2")
    assert other.get(f"/api/submissions/{row['id']}/file").status_code == 404
    assert other.get(f"/api/assignments/{assignment_id}/submissions").status_code == 403
    assert other.get(f"/api/grades/enrollments/{world.members[0].id}/history").status_code == 404
    assert api("dosen2").get(f"/api/submissions/{row['id']}/file").status_code == 404
    download = client.get(f"/api/submissions/{row['id']}/file")
    assert download.data == b"%PDF-1.4 isi" and "attachment" in download.headers["Content-Disposition"]


@pytest.mark.parametrize("content, name", [(b"MZ\x90", "virus.exe"), (b"MZ\x90", "tugas.pdf"), (b"PK bukan zip", "tugas.docx"), (b"", "kosong.pdf"), (b"a\x00b", "catatan.txt")])
def test_berkas_pengumpulan_diperiksa(api, world, content, name):
    assignment_id = create(api("dosen1"), world.meetings[0]).get_json()["data"]["id"]
    assert submit(api("mhs1"), assignment_id, file=(io.BytesIO(content), name)).status_code == 422
    assert not list(storage.folder("pengumpulan").rglob(f"{assignment_id}/*"))


def test_mengganti_berkas_menghapus_berkas_lama(api, world):
    assignment_id = create(api("dosen1"), world.meetings[0]).get_json()["data"]["id"]
    student = api("mhs1")
    for text in (b"%PDF-1", b"%PDF-2"):
        submit(student, assignment_id, file=(io.BytesIO(text), "tugas.pdf"))
    files = list((storage.folder("pengumpulan") / str(assignment_id)).iterdir())
    assert [path.read_bytes() for path in files] == [b"%PDF-2"]


def test_batas_waktu(api, world):
    client, student = api("dosen1"), api("mhs1")
    assert create(client, world.meetings[0], due=now() - timedelta(hours=1)).status_code == 422
    strict = create(client, world.meetings[0], "Ketat", allow_late=False).get_json()["data"]["id"]
    loose = create(client, world.meetings[0], "Longgar").get_json()["data"]["id"]
    db.session.execute(db.update(Assignment).values(due_at=now() - timedelta(hours=1)))
    db.session.commit()
    assert submit(student, strict).status_code == 409
    assert submit(student, loose).get_json()["data"]["late"] is True


def test_tugas_dengan_pengumpulan_tidak_bisa_dihapus(api, world):
    client = api("dosen1")
    assignment_id = create(client, world.meetings[0]).get_json()["data"]["id"]
    submit(api("mhs1"), assignment_id)
    assert client.delete(f"/api/assignments/{assignment_id}").status_code == 409
    other = create(client, world.meetings[1]).get_json()["data"]["id"]
    assert client.delete(f"/api/attendance/meetings/{world.meetings[1].id}").status_code == 409
    assert client.delete(f"/api/assignments/{other}").status_code == 200


def test_dosen_tidak_bisa_membuat_tugas_di_kelas_lain(api, world):
    other = Meeting(class_id=world.classes[1].id, number=1, date=today())
    db.session.add(other)
    db.session.commit()
    assert create(api("dosen1"), other).status_code == 404
    assert create(api("mhs1"), world.meetings[0]).status_code == 403


def test_pengingat_tugas_hanya_sekali(api, world):
    assignment_id = create(api("dosen1"), world.meetings[0], due=now() + timedelta(hours=20)).get_json()["data"]["id"]
    submit(api("mhs1"), assignment_id)
    assert assignments.remind() == 1  # Hanya mahasiswa 2 yang belum mengumpulkan.
    db.session.commit()
    assert assignments.remind() == 0
    owner = db.session.scalar(db.select(Notification.user_id).where(Notification.dedup_key.isnot(None)))
    assert owner == world.students[1].user_id


def test_nilai_gagal_membuat_alert_dan_pulih(api, world):
    client, klass, member = api("dosen1"), world.classes[0], world.members[0]
    put_scores(client, klass, member, Tugas=20, UTS=30, UAS=30)
    assert db.session.scalar(db.select(db.func.count(Alert.id)).where(Alert.rule == "nilai", Alert.open_key.isnot(None))) == 1
    put_scores(client, klass, member, UTS=90, UAS=90)
    assert db.session.scalar(db.select(db.func.count(Alert.id)).where(Alert.rule == "nilai", Alert.open_key.isnot(None))) == 0
    assert db.session.scalar(db.select(Grade.is_passed)) is True
