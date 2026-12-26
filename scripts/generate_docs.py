"""Membuat dokumentasi yang bersumber dari kode: API, database, matriks izin, indeks diagram, dan laporan pengujian."""
import csv
import json
import platform
import sys
from pathlib import Path
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from sqlalchemy.dialects import mysql  # noqa: E402

from application import create_app  # noqa: E402
from application.extensions import db  # noqa: E402
from application.permissions import PERMISSIONS, ROLES  # noqa: E402

DOCS = ROOT / "documentation"
NOTE = "Berkas ini dibuat oleh `scripts/generate_docs.py`. Ubah kodenya, lalu jalankan ulang skrip.\n"


def write(path, *parts):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(parts) + "\n", encoding="utf-8")
    print(path.relative_to(ROOT))


def cell(text):
    return str(text).replace("|", "\\|").replace("\n", " ")


def api(app):
    groups = {}
    for rule in sorted(app.url_map.iter_rules(), key=lambda item: item.rule):
        meta = getattr(app.view_functions[rule.endpoint], "api", None)
        if meta:
            groups.setdefault(rule.rule.split("/")[2], []).append((rule, meta))
    total = sum(len(items) for items in groups.values())
    out = ["# API Documentation", "", NOTE, f"Total {total} endpoint. Basis alamat `/api`.", "", "## Aturan umum", "",
           "1. Autentikasi memakai cookie sesi. Semua endpoint memerlukan login, kecuali `POST /api/auth/login`.",
           "2. POST, PUT, dan DELETE memerlukan header `X-CSRFToken`. Nilainya ada di tag `<meta name=\"csrf-token\">`.",
           "3. Respons sukses: `{\"data\": ..., \"meta\": {\"page\", \"per_page\", \"total\", \"pages\"}}`. `meta` hanya ada pada daftar.",
           "4. Respons gagal: `{\"error\": {\"code\": \"validation_error\", \"message\": \"...\", \"fields\": {\"nim\": \"Wajib diisi.\"}}}`.", "",
           "| Status | Arti |", "|---|---|", "| 200, 201, 202 | Berhasil, dibuat, masuk antrean |", "| 400 | Aturan proses dilanggar atau token CSRF salah |", "| 401 | Belum login |",
           "| 403 | Peran tidak memiliki izin |", "| 404 | Data tidak ada atau di luar cakupan pengguna |", "| 409 | Bentrok dengan data lain |", "| 413 | Berkas melebihi 10 MB |", "| 422 | Validasi gagal. Rincian di `fields` |", "| 500 | Kesalahan server |", ""]
    for group, items in groups.items():
        out += [f"## /api/{group}", ""]
        for rule, meta in items:
            method = next(iter(rule.methods - {"HEAD", "OPTIONS"}))
            roles = "Publik" if meta["public"] else ", ".join(PERMISSIONS[meta["permission"]][0]) if meta["permission"] else "semua peran"
            out += [f"### {method} {rule.rule}", "", f"{meta['summary']}.", "", f"Izin: {'`' + meta['permission'] + '`, ' if meta['permission'] else ''}{roles}. Status sukses: {meta['status']}.", ""]
            for title, schema in (("Query", meta["query"]), ("Isi JSON", meta["body"])):
                if schema:
                    out += [f"{title}:", "", "| Nama | Tipe |", "|---|---|", *(f"| `{name}` | {cell(field.describe())} |" for name, field in schema.items()), ""]
    out += ["## Contoh respons", ""]
    from datetime import date

    from application.models import Student
    from application.routes import serializers
    sample = serializers.student(Student(id=1, nim="24010001", name="Nama Mahasiswa", email="nama@example.com", program="Informatika", entry_year=2024, status="aktif"))
    out += ["`GET /api/students?per_page=1`", "", "```json", json.dumps({"data": [sample], "meta": {"page": 1, "per_page": 1, "total": 44, "pages": 44}}, indent=2), "```", "",
            "Bentuk setiap objek didefinisikan di `application/routes/serializers.py`.", f"\nDiperbarui {date.today():%d-%m-%Y}."]
    write(DOCS / "02_System_Architecture" / "API.md", *out)


PURPOSE = {
    "users": "Akun login", "students": "Data mahasiswa", "lecturers": "Data dosen", "semesters": "Periode akademik. Satu aktif", "courses": "Mata kuliah dan SKS", "classes": "Kelas per semester beserta dosennya",
    "user_preferences": "Tema, animasi, dan suara per pengguna", "grade_components": "Komposisi nilai per kelas", "component_scores": "Nilai per komponen per peserta", "assignments": "Tugas per pertemuan", "submissions": "Pengumpulan dan penilaian tugas",
    "grade_history": "Riwayat perubahan nilai", "enrollments": "Pendaftaran mahasiswa ke kelas", "meetings": "Pertemuan kelas", "attendance": "Status hadir per peserta per pertemuan", "grades": "Nilai akhir per pendaftaran", "grade_scales": "Kategori nilai huruf",
    "alerts": "Alert dan riwayatnya", "notifications": "Notifikasi in-app dan email", "notification_logs": "Riwayat percobaan kirim email", "automation_jobs": "Jadwal job", "automation_logs": "Antrean dan riwayat eksekusi",
    "worker_heartbeats": "Tanda hidup worker", "imports": "Berkas mahasiswa, nilai, dan presensi yang diperiksa", "activity_logs": "Jejak aktivitas", "system_settings": "Pengaturan aktif"}


def database():
    tables = db.metadata.sorted_tables
    out = ["# Database Documentation", "", NOTE, f"{len(tables)} tabel InnoDB, utf8mb4. Diagram terkait: SAAS-D06.", "", "Kunci tamu bersifat RESTRICT agar riwayat akademik tidak terhapus. Kolom pencatat pengguna bersifat SET NULL agar log tetap ada setelah akun dihapus.", "",
           "| Tabel | Kegunaan |", "|---|---|", *(f"| `{table.name}` | {PURPOSE[table.name]} |" for table in tables), ""]
    for table in tables:
        out += [f"## {table.name}", "", "| Kolom | Tipe | Wajib | Kunci |", "|---|---|---|---|"]
        for column in table.columns:
            keys = ["PK"] if column.primary_key else []
            keys += ["unik"] if column.unique else []
            keys += [f"FK ke {key.target_fullname}, {key.ondelete}" for key in column.foreign_keys]
            out.append(f"| `{column.name}` | {column.type.compile(dialect=mysql.dialect())} | {'tidak' if column.nullable else 'ya'} | {'; '.join(keys)} |")
        extra = [f"Unik gabungan: {', '.join(c.name for c in item.columns)}" for item in table.constraints if isinstance(item, db.UniqueConstraint) and len(item.columns) > 1]
        extra += [f"Pemeriksaan: `{item.sqltext}`" for item in table.constraints if isinstance(item, db.CheckConstraint)]
        extra += [f"Indeks: {', '.join(c.name for c in item.columns)}" for item in table.indexes if not item.unique]
        out += ["", *(f"- {text}" for text in sorted(extra)), ""]
    write(DOCS / "05_ERD" / "DATABASE.md", *out)


def security():
    out = ["# Security Documentation", "", NOTE, "Diagram terkait: SAAS-D10.", "", "## Kontrol", "", "| Risiko | Kontrol | Lokasi |", "|---|---|---|",
           "| Pencurian kata sandi | Hash scrypt dengan salt. Kata sandi sementara wajib diganti | `models/people.py` |",
           "| Tebak kata sandi | Kunci akun 15 menit setelah 5 kali gagal. Pesan gagal seragam | `services/accounts.py` |",
           "| Pembajakan sesi | Cookie HttpOnly dan SameSite Lax, sesi baru saat login, sesi lama gugur saat kata sandi berubah | `routes/identity.py`, `config.py` |",
           "| CSRF | Token pada semua POST, PUT, DELETE | Flask-WTF |", "| Lompat peran | Izin per endpoint dan cakupan data per query | `utils/api.py`, `repositories/scope.py` |",
           "| SQL injection | SQLAlchemy dengan parameter. Kolom sort memakai daftar tetap | `utils/api.py` |", "| XSS | Teks masuk sebagai text node. CSP melarang script inline | `static/js/core/dom.js`, `application/__init__.py` |",
           "| Berkas berbahaya | Jenis dan ukuran diperiksa dari isinya. Foto ditulis ulang. Berkas disimpan di luar folder statis dengan nama acak dan selalu diunduh sebagai lampiran | `services/storage.py`, `services/tabular.py` |", "| Formula Excel berbahaya | Teks berawalan =, +, -, @ dinetralkan | `services/exporting.py` |",
           "| Redirect palsu | Parameter next hanya menerima alamat lokal | `routes/pages.py` |", "| Kredensial bocor | Semua di .env yang diabaikan Git | `.gitignore` |", "| Kehilangan data | Backup harian dengan checksum | `services/backup.py` |", "",
           "## Matriks hak akses", "", "Dosen dibatasi pada kelas yang diampu. Mahasiswa dibatasi pada datanya sendiri.", "", "| Izin | Keterangan | Administrator | Dosen | Mahasiswa |", "|---|---|---|---|---|"]
    out += [f"| `{name}` | {text} | " + " | ".join("Ya" if role in roles else "" for role in ROLES) + " |" for name, (roles, text) in PERMISSIONS.items()]
    out += ["", "## Tanggung jawab operator", "", "1. Pasang HTTPS sebelum aplikasi diakses dari komputer lain.", "2. Batasi akses folder `backups`, `data`, dan berkas `.env`.", "3. Hapus akun contoh sebelum memakai data asli."]
    write(DOCS / "08_Security" / "SECURITY.md", *out)


PLACES = (("02_System_Architecture/DIAGRAMS.md", "Architecture Diagrams", ("D01", "D02")), ("03_UML/README.md", "UML Documentation", ("D03", "D04", "D05", "D08")), ("04_DFD/README.md", "DFD Documentation", ("D07",)),
          ("05_ERD/DIAGRAMS.md", "ERD Documentation", ("D06",)), ("06_Business_Process/README.md", "Business Process Documentation", ("D04",)), ("07_Automation/DIAGRAMS.md", "Automation Diagram", ("D09",)), ("08_Security/DIAGRAMS.md", "Security Diagram", ("D10",)))


def diagrams():
    rows = {row["ID"][5:]: row for row in csv.DictReader(open(ROOT / "drawio" / "index.csv", encoding="utf-8-sig"))}
    out = ["# Diagram Index", "", NOTE, "Sepuluh diagram utama. Berkas yang bisa diedit ada di `editable/`. Ekspor ada di `exports/SVG`, `exports/PNG`, dan `exports/PDF`.", "",
           "| ID | Nama | Tujuan | Ruang lingkup | Halaman | Berkas | Pemeriksaan |", "|---|---|---|---|---|---|---|"]
    out += [f"| {r['ID']} | {r['Nama']} | {r['Tujuan']} | {r['Ruang lingkup']} | {r['Halaman']} | [{r['Berkas']}](editable/{r['Berkas']}) | {r['Pemeriksaan']} |" for r in rows.values()]
    out += ["", "## Cara pemeriksaan", "", "1. Logika: tabel, tipe data, dan hak akses dibaca dari kode. Aliran luar DFD Level 0 dan Level 1 dibandingkan otomatis.",
            "2. Notasi: UML untuk D03, D04, D05, dan D08. Crow's Foot untuk D06. Gane-Sarson untuk D07.",
            "3. Visual: skrip memeriksa teks keluar simbol, simbol bertumpuk, konektor menembus simbol, konektor berimpit, dan label tertutup. Hasil ekspor juga dilihat satu per satu.",
            "4. Berkas: setiap berkas dibuka dan diekspor oleh draw.io Desktop.", "", "Bangun ulang dengan `python drawio/source/build.py --export`."]
    write(ROOT / "drawio" / "DIAGRAM_INDEX.md", *out)
    for target, title, codes in PLACES:
        body = []
        for code in codes:
            r = rows[code]
            stem, pages = Path(r["Berkas"]).stem, int(r["Halaman"])
            body += [f"## {r['ID']} {r['Nama']}", "", r["Tujuan"], ""]
            body += [f"![{r['Nama']}](../../drawio/exports/PNG/{stem}{f'-Halaman-{n}' if pages > 1 else ''}.png)\n" for n in range(1, pages + 1)]
            body += [f"Sumber: `drawio/editable/{r['Berkas']}`", ""]
        write(DOCS / target, f"# {title}", "", NOTE, *body)


UNTESTED = (("Instalasi dan pemakaian di Windows 10 dan 11", "Lingkungan pengujian memakai Linux. Skrip PowerShell hanya lolos pemeriksaan sintaks"), ("Windows Task Scheduler", "Memerlukan Windows"),
            ("Pengiriman ke server email internet", "Diuji dengan server SMTP lokal, tanpa STARTTLS dan login"), ("Notifikasi browser saat tab tersembunyi", "Memerlukan izin pengguna di desktop. Suara dan polling sudah diuji"),
            ("Firefox, Safari, dan ponsel fisik", "Pengujian memakai Chromium dengan ukuran layar simulasi"), ("Performa 3D pada GPU nyata", "Pengujian memakai render perangkat lunak"),
            ("Beban banyak pengguna bersamaan", "Belum ada uji beban"), ("MariaDB 10.4 bawaan XAMPP", "Pengujian memakai MySQL 8.0 dan MariaDB 10.11"))


def tests():
    out = ["# Testing Report", "", NOTE, f"Lingkungan: Python {platform.python_version()}, {platform.system()}, MySQL 8.0, Chromium.", ""]
    suite = ElementTree.parse(ROOT / "reports" / "pytest.xml").getroot().find("testsuite")
    browser = json.loads((ROOT / "reports" / "browser" / "hasil.json").read_text(encoding="utf-8"))
    failed = int(suite.get("failures")) + int(suite.get("errors"))
    total = int(suite.get("tests"))
    out += ["## Ringkasan", "", "| Kelompok | Jumlah | PASSED | FAILED |", "|---|---|---|---|", f"| pytest (unit, integrasi, API, keamanan) | {total} | {total - failed} | {failed} |",
            f"| Browser (fungsional, responsif, 3D, performa) | {len(browser)} | {sum(b['status'] == 'PASSED' for b in browser)} | {sum(b['status'] == 'FAILED' for b in browser)} |", f"| Belum diuji | {len(UNTESTED)} | | |", "",
            "Seluruh pytest juga lulus pada MariaDB 10.11 dan Python 3.13. Pembaruan dari versi sebelumnya diuji pada MySQL 8.0 dan MariaDB 10.11 dengan data contoh: jumlah seluruh nilai sebelum dan sesudah migrasi sama. Hasil ini tidak berarti aplikasi bebas dari bug.", "", "Bukti: `reports/pytest.xml`, `reports/browser/hasil.json`, dan tangkapan layar di `reports/browser/`.", "",
            "## Pengujian browser", "", "| Nama | Skenario | Expected | Actual | Status |", "|---|---|---|---|---|"]
    out += [f"| {cell(b['name'])} | {cell(b['scenario'])} | {cell(b['expected'])} | {cell(b['actual'])} | {b['status']} |" for b in browser]
    out += ["", "## Pengujian pytest", "", "Skenario tertulis di nama fungsi. Expected result adalah seluruh assertion di fungsi itu benar.", ""]
    titles = {"test_unit": "Unit testing", "test_access": "Autentikasi, RBAC, dan keamanan", "test_academic": "Modul akademik, import, dan laporan", "test_assignments": "Komposisi nilai, tugas, dan riwayat", "test_files": "Berkas nilai dan presensi", "test_profile": "Foto, preferensi, notifikasi, dan daftar hadir", "test_automation": "Alert, email, worker, scheduler, dan backup"}
    groups = {}
    for case in suite.findall("testcase"):
        groups.setdefault(case.get("classname").split(".")[-1], []).append(case)
    for name, cases in groups.items():
        out += [f"### {titles[name]}", "", "| Pengujian | Actual | Status |", "|---|---|---|"]
        for case in cases:
            bad = case.find("failure") is not None or case.find("error") is not None
            text = case.get("name").removeprefix("test_").replace("_", " ")
            out.append(f"| {cell(text)} | {'Assertion gagal' if bad else 'Semua assertion benar'}, {float(case.get('time')):.2f} detik | {'FAILED' if bad else 'PASSED'} |")
        out.append("")
    out += ["## NOT TESTED", "", "| Pengujian | Alasan | Status |", "|---|---|---|", *(f"| {name} | {why} | NOT TESTED |" for name, why in UNTESTED)]
    write(ROOT / "reports" / "TEST_REPORT.md", *out)


if __name__ == "__main__":
    application = create_app()
    with application.app_context():
        api(application)
        database()
        security()
        diagrams()
        tests()
