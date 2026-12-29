"""Autentikasi, RBAC, dan cakupan data."""
import re

import pytest

from application import create_app
from application.extensions import db
from application.models import ActivityLog, Student, User
from tests.conftest import PASSWORD, forget_request


def test_login_berhasil_dan_tercatat(api):
    me = api("admin").get("/api/auth/me").get_json()["data"]
    assert me["role"] == "admin" and "password_hash" not in me
    assert db.session.scalar(db.select(ActivityLog.id).where(ActivityLog.action == "login_berhasil"))


def test_kata_sandi_disimpan_sebagai_hash(world):
    assert PASSWORD not in world.admin.password_hash and world.admin.password_hash.startswith("scrypt:")


def test_akun_terkunci_setelah_lima_kegagalan(api):
    client = api()
    for _ in range(5):
        assert client.post("/api/auth/login", {"username": "admin", "password": "salah"}).status_code == 400
    response = client.post("/api/auth/login", {"username": "admin", "password": PASSWORD})
    assert response.status_code == 400 and "terkunci" in response.get_json()["error"]["message"]


def test_pesan_gagal_sama_untuk_akun_tidak_ada(api):
    client = api()
    messages = {client.post("/api/auth/login", {"username": name, "password": "salah"}).get_json()["error"]["message"] for name in ("admin", "hantu")}
    assert len(messages) == 1


def test_ganti_kata_sandi_mengakhiri_sesi_lain(api):
    first, second = api("admin"), api("admin")
    assert first.put("/api/auth/password", {"current_password": PASSWORD, "new_password": "SandiBaru12345"}).status_code == 200
    assert first.get("/api/auth/me").status_code == 200
    assert second.get("/api/auth/me").status_code == 401


def test_akun_nonaktif_langsung_kehilangan_akses(api, world):
    client = api("dosen1")
    world.lecturers[0].user.is_enabled = False
    assert client.get("/api/classes").status_code == 401


def test_kata_sandi_sementara_wajib_diganti(api, world):
    result = api("admin").post(f"/api/users/{world.lecturers[0].user.id}/reset-password").get_json()["data"]
    client = api()
    client.post("/api/auth/login", {"username": "dosen1", "password": result["temporary_password"]})
    assert client.get("/api/classes").status_code == 403
    assert client.put("/api/auth/password", {"current_password": result["temporary_password"], "new_password": "SandiBaru12345"}).status_code == 200
    assert client.get("/api/classes").status_code == 200


def test_semua_endpoint_menolak_pengunjung_tanpa_login(app, api):
    client, checked = api(), 0
    for rule in app.url_map.iter_rules():
        meta = getattr(app.view_functions[rule.endpoint], "api", None)
        if meta is None or meta["public"]:
            continue
        url = re.sub(r"<any\([^>]+>", "nilai", rule.rule).replace("<name>", "x")
        url = "/".join("1" if part.startswith("<int:") else part for part in url.split("/"))
        for method in rule.methods - {"HEAD", "OPTIONS"}:
            assert client.open(url, method=method).status_code == 401, (method, url)
            checked += 1
    assert checked > 90


@pytest.mark.parametrize("username", ["dosen1", "mhs1"])
def test_peran_tidak_bisa_melewati_izin(app, api, username):
    """Setiap endpoint dengan izin yang tidak dimiliki peran harus menjawab 403."""
    from application.permissions import PERMISSIONS
    client, role = api(username), "dosen" if username == "dosen1" else "mahasiswa"
    checked = 0
    for rule in app.url_map.iter_rules():
        meta = getattr(app.view_functions[rule.endpoint], "api", None)
        if not meta or not meta["permission"] or role in PERMISSIONS[meta["permission"]][0]:
            continue
        url = re.sub(r"<any\([^>]+>", "nilai", rule.rule).replace("<name>", "x")
        url = "/".join("1" if part.startswith("<int:") else part for part in url.split("/"))
        for method in rule.methods - {"HEAD", "OPTIONS"}:
            assert client.open(url, method=method, json={}).status_code == 403, (method, url)
            checked += 1
    assert checked > 25


def test_dosen_hanya_mengakses_kelasnya(api, world):
    client = api("dosen1")
    assert [row["id"] for row in client.get("/api/classes").get_json()["data"]] == [world.classes[0].id]
    other = world.classes[1].id
    assert client.get(f"/api/classes/{other}").status_code == 404
    assert client.get(f"/api/attendance?class_id={other}").status_code == 404
    body = {"items": [{"enrollment_id": world.members[2].id, "scores": [{"component_id": world.classes[1].components[0].id, "score": 100}]}]}
    assert client.put(f"/api/grades/classes/{other}", body).status_code == 404
    assert client.put(f"/api/grades/classes/{world.classes[0].id}", body).status_code == 422
    assert client.get(f"/api/students/{world.students[2].id}").status_code == 404
    assert client.get(f"/api/reports/nilai?format=xlsx&class_id={other}").status_code == 404
    assert client.get("/api/reports/mahasiswa?format=pdf").status_code == 403


def test_mahasiswa_hanya_melihat_datanya_sendiri(api, world):
    client = api("mhs1")
    assert [row["nim"] for row in client.get("/api/students").get_json()["data"]] == ["M1"]
    assert {row["nim"] for row in client.get("/api/grades").get_json()["data"]} == {"M1"}
    assert {row["nim"] for row in client.get(f"/api/attendance?class_id={world.classes[0].id}").get_json()["data"]} == {"M1"}
    assert client.get(f"/api/students/{world.students[1].id}").status_code == 404


def test_administrator_terakhir_tidak_bisa_diturunkan(api, world):
    body = {"full_name": "Admin", "email": None, "role": "dosen", "is_enabled": True}
    assert api("admin").put(f"/api/users/{world.admin.id}", body).status_code == 409


def test_halaman_mengalihkan_ke_login(api):
    response = api().get("/mahasiswa")
    assert response.status_code == 302 and response.location.endswith("/login?next=/mahasiswa")


def test_redirect_login_menolak_alamat_luar(app, world):
    for target in ("https://jahat.example", "//jahat.example", "/\\jahat.example"):
        client = app.test_client()
        forget_request()
        response = client.post("/login", query_string={"next": target}, data={"username": "admin", "password": PASSWORD})
        assert response.location == "/"


def test_csrf_menolak_permintaan_tanpa_token(app, world):
    class Strict:
        pass
    config = type("Strict", (), {**{k: app.config[k] for k in ("SECRET_KEY", "SQLALCHEMY_DATABASE_URI", "LOG_DIR", "REPORT_DIR", "BACKUP_DIR",
                                                             "MAX_CONTENT_LENGTH", "SMTP_HOST", "MAIL_FROM")}, "TESTING": True, "WTF_CSRF_ENABLED": True})
    client = create_app(config).test_client()
    response = client.post("/api/auth/login", json={"username": "admin", "password": PASSWORD})
    assert response.status_code == 400 and response.get_json()["error"]["code"] == "csrf_failed"
    first_token = client.get("/api/auth/csrf").get_json()["data"]["csrf_token"]
    assert client.post("/api/auth/login", json={"username": "admin", "password": PASSWORD}, headers={"X-CSRFToken": first_token}).status_code == 200
    assert client.post("/api/auth/logout", json={}, headers={"X-CSRFToken": first_token}).status_code == 400
    second_token = client.get("/api/auth/csrf").get_json()["data"]["csrf_token"]
    assert client.post("/api/auth/logout", json={}, headers={"X-CSRFToken": second_token}).status_code == 200


def test_sql_injection_pada_pencarian(api):
    client = api("admin")
    for text in ("' OR 1=1 -- ", "%", "_", "\\"):
        assert client.get("/api/students", query_string={"q": text}).get_json()["data"] == []
    assert client.get("/api/students?sort=(SELECT 1)").status_code == 422
    assert db.session.scalar(db.select(db.func.count(Student.id))) == 3


def test_teks_html_dikirim_sebagai_json_dan_header_keamanan_ada(api):
    client = api("admin")
    body = {"nim": "X1", "name": "<script>alert(1)</script>", "program": "Informatika", "entry_year": 2024}
    assert client.post("/api/students", body).status_code == 201
    response = client.get("/api/students?q=script")
    assert response.mimetype == "application/json" and "script-src 'self'" in response.headers["Content-Security-Policy"]
    assert response.headers["X-Content-Type-Options"] == "nosniff"


def test_pengguna_baru_mendapat_kata_sandi_sekali_pakai(api):
    result = api("admin").post("/api/users", {"username": "admin2", "full_name": "Admin 2"}).get_json()["data"]
    user = db.session.scalar(db.select(User).where(User.username == "admin2"))
    assert user.must_change_password and user.check_password(result["temporary_password"])
