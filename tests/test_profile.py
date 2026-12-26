"""Foto profil, preferensi, notifikasi, dan daftar hadir."""
import io
from datetime import timedelta

import pytest
from PIL import Image

from application.extensions import db
from application.models import Alert, Notification, User
from application.services import backup, notifications, storage
from application.utils.clock import today


def picture(kind="JPEG", size=(400, 300)):
    buffer = io.BytesIO()
    Image.new("RGB", size, "teal").save(buffer, kind)
    return buffer.getvalue()


def send_photo(client, content, name="foto.jpg"):
    return client.put("/api/profile/photo", data={"file": (io.BytesIO(content), name)}, content_type="multipart/form-data")


def test_foto_diunggah_diganti_dan_dihapus(api, world):
    client = api("mhs1")
    url = send_photo(client, picture()).get_json()["data"]["photo"]
    stored = Image.open(io.BytesIO(client.get(url).data))
    assert (stored.format, stored.size) == ("JPEG", (512, 512))
    assert send_photo(client, picture("PNG"), "foto.png").get_json()["data"]["photo"] != url
    assert len(list(storage.folder("foto").iterdir())) == 1
    assert client.delete("/api/profile/photo").status_code == 200
    assert client.get(url).status_code == 404 and not list(storage.folder("foto").iterdir())


@pytest.mark.parametrize("content, name", [(b"<svg onload=alert(1)>", "foto.jpg"), (picture("GIF"), "foto.jpg"), (picture(), "foto.svg"),
                                           (picture(size=(50, 50)), "foto.jpg"), (b"0" * (3 * 1024 * 1024 + 1), "foto.jpg")])
def test_foto_tidak_valid_ditolak(api, content, name):
    assert send_photo(api("mhs1"), content, name).status_code == 422


def test_foto_mengikuti_cakupan(api, world):
    url = send_photo(api("mhs1"), picture()).get_json()["data"]["photo"]
    assert api("dosen1").get(url).status_code == 200
    assert api("admin").get(url).status_code == 200
    for outsider in ("dosen2", "mhs2"):
        assert api(outsider).get(url).status_code == 404

    lecturer = send_photo(api("dosen1"), picture()).get_json()["data"]["photo"]
    assert api("mhs1").get(lecturer).status_code == 200 and api("mhs3").get(lecturer).status_code == 404


def test_foto_ikut_dalam_backup(api, app):
    url = send_photo(api("mhs1"), picture()).get_json()["data"]["photo"]
    path, _, _ = backup.create()
    api("mhs1").delete("/api/profile/photo")
    backup.restore(path)
    assert api("mhs1").get(url).status_code == 200


def test_preferensi_tersimpan_dan_mengikuti_peran(api):
    assert api("dosen1").get("/api/auth/me").get_json()["data"]["preferences"] == {"theme": "sistem", "motion": "minimal", "sound": True, "browser": True}
    client = api("mhs1")
    assert client.get("/api/auth/me").get_json()["data"]["preferences"]["motion"] == "aktif"
    client.put("/api/preferences", {"theme": "gelap", "motion": "nonaktif", "sound": False})
    assert api("mhs1").get("/api/auth/me").get_json()["data"]["preferences"] == {"theme": "gelap", "motion": "nonaktif", "sound": False, "browser": True}
    page = api("mhs1").get("/").get_data(as_text=True)
    assert 'data-theme="gelap"' in page and 'data-motion="nonaktif"' in page and 'data-role="mahasiswa"' in page
    assert client.put("/api/preferences", {"theme": "pelangi"}).status_code == 422


def test_identitas_profil(api):
    student = api("mhs1").get("/api/auth/me").get_json()["data"]["identity"]
    assert (student["nim"], student["entry_year"], student["program"]) == ("M1", 2024, "Informatika") and student["semester"]
    assert api("dosen1").get("/api/auth/me").get_json()["data"]["identity"]["nidn"] == "D1"
    assert api("admin").get("/api/auth/me").get_json()["data"]["identity"] is None


@pytest.fixture
def mail(world):
    owner = world.students[0].user
    for index in range(4):
        notifications.in_app(owner, f"Kabar {index}", "Isi", category="tugas" if index % 2 else "nilai", source="Kelas A")
    notifications.in_app(world.students[1].user, "Milik orang lain", "Isi")
    db.session.commit()
    return [row.id for row in db.session.scalars(db.select(Notification).order_by(Notification.id))]


def test_notifikasi_dibaca_dan_dibatalkan(api, mail):
    client = api("mhs1")
    first = client.get("/api/notifications").get_json()
    assert [row["title"] for row in first["data"]] == ["Kabar 3", "Kabar 2", "Kabar 1", "Kabar 0"]
    assert first["meta"]["counts"] == {"all": 4, "unread": 4, "read": 0}
    client.put(f"/api/notifications/{mail[0]}", {"read": True})
    assert client.get("/api/notifications?unread=false").get_json()["meta"]["total"] == 1
    client.put(f"/api/notifications/{mail[0]}", {"read": False})
    assert client.get("/api/notifications/poll").get_json()["data"]["unread"] == 4
    assert client.get("/api/notifications?category=tugas&q=Kabar 1").get_json()["meta"]["total"] == 1


def test_notifikasi_dihapus_permanen(api, mail):
    client = api("mhs1")
    assert client.delete(f"/api/notifications/{mail[0]}").status_code == 200
    assert client.post("/api/notifications/bulk", {"action": "delete", "items": [{"id": mail[1]}, {"id": mail[4]}]}).get_json()["data"]["changed"] == 1
    assert db.session.scalars(db.select(Notification.id).order_by(Notification.id)).all() == mail[2:]
    assert client.post("/api/notifications/bulk", {"action": "delete"}).status_code == 422
    assert client.post("/api/notifications/bulk", {"action": "read", "all": True}).get_json()["data"]["changed"] == 2
    assert client.post("/api/notifications/bulk", {"action": "delete", "all": True}).get_json()["data"]["changed"] == 2
    assert db.session.scalars(db.select(Notification.id)).all() == [mail[4]]  # Milik orang lain tetap ada.
    assert client.delete(f"/api/notifications/{mail[4]}").status_code == 404


def _presence(client, meeting, *rows):
    return client.put(f"/api/attendance/meetings/{meeting.id}/records", {"items": [
        {"enrollment_id": member.id, "status": status, **extra} for member, status, extra in rows]})


def test_daftar_hadir_lengkap_dan_bisa_diekspor(api, world):
    client, (one, two) = api("dosen1"), world.members[:2]
    _presence(client, world.meetings[0], (one, "hadir", {"arrived_at": "08:05"}), (two, "sakit", {"note": "Surat dokter", "arrived_at": "08:00"}))
    data = client.get(f"/api/attendance/meetings/{world.meetings[0].id}").get_json()["data"]
    assert [(r["nim"], r["entry_year"], r["status"], r["arrived_at"], r["note"]) for r in data["items"]] == [
        ("M1", 2024, "hadir", "08:05", None), ("M2", 2024, "sakit", None, "Surat dokter")]
    for kind in ("pdf", "xlsx"):
        assert client.get(f"/api/attendance/meetings/{world.meetings[0].id}/export?format={kind}").status_code == 200
    assert api("dosen2").get(f"/api/attendance/meetings/{world.meetings[0].id}/export?format=pdf").status_code == 404
    assert client.put(f"/api/attendance/meetings/{world.meetings[0].id}", {"number": 1, "date": (today() + timedelta(days=2)).isoformat(), "status": "berlangsung"}).status_code == 422


def test_persentase_sama_di_semua_tempat(api, world):
    """Dashboard, rekap, detail mahasiswa, dan laporan membaca hitungan yang sama."""
    client, (one, two) = api("dosen1"), world.members[:2]
    for index, meeting in enumerate(world.meetings[:3]):
        _presence(client, meeting, (one, "hadir", {}), (two, "hadir" if index else "alpa", {}))
    recap = {row["nim"]: row["percent"] for row in client.get("/api/attendance").get_json()["data"]}
    assert recap == {"M1": 100, "M2": 200 / 3}
    own = api("mhs2")
    dashboard = own.get("/api/dashboard").get_json()["data"]
    detail = client.get(f"/api/students/{two.student_id}").get_json()["data"]["classes"][0]
    assert dashboard["attendance"]["average"] == dashboard["courses"][0]["percent"] == detail["percent"] == recap["M2"]
    assert db.session.scalar(db.select(Alert.title).where(Alert.open_key.isnot(None), Alert.rule == "kehadiran")).startswith("Kehadiran Mahasiswa 2 66,7%")
    lecturer = client.get("/api/dashboard").get_json()["data"]["attendance"]
    assert lecturer["average"] == 500 / 6
    trend = lecturer["trend"]
    assert [row["percent"] for row in trend] == [50, 100, 100]


def test_perubahan_presensi_memperbarui_alert_tanpa_ganda(api, world):
    client, (one, two) = api("dosen1"), world.members[:2]
    for _ in range(2):
        _presence(client, world.meetings[0], (one, "hadir", {}), (two, "alpa", {}))
    count = lambda: db.session.scalar(db.select(db.func.count(Alert.id)).where(Alert.open_key.isnot(None), Alert.rule == "kehadiran"))
    assert count() == 1
    unread = api("mhs2").get("/api/notifications?category=kehadiran").get_json()["data"]
    assert len(unread) == 1 and unread[0]["source"] == "Mata Kuliah 1 A"
    _presence(client, world.meetings[0], (one, "hadir", {}), (two, "hadir", {}))
    assert count() == 0


def test_login_json_memberi_alamat_tujuan(app, world):
    from tests.conftest import PASSWORD, forget_request
    client = app.test_client()
    forget_request()
    headers = {"Accept": "application/json"}
    assert client.post("/login", data={"username": "mhs1", "password": "salah"}, headers=headers).status_code == 401
    forget_request()
    response = client.post("/login?next=/tugas", data={"username": "mhs1", "password": PASSWORD}, headers=headers)
    assert response.get_json()["data"]["redirect"] == "/tugas"
    assert db.session.scalar(db.select(db.func.count(User.id))) == 6
