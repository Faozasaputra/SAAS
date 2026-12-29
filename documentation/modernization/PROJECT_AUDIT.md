# PROJECT AUDIT — SMART ACADEMIC AUTOMATION SYSTEM (SAAS)

**Fase:** FASE 1 — Audit Menyeluruh Project  
**Tanggal Audit:** 27 Desember 2026  
**Status Kode Sumber:** Read-Only (Tidak ada berkas aplikasi existing yang diubah atau dihapus)  
**Versi Baseline Project:** SAAS v3 (`Revision ID: 9fbd34849a62`)

---

## Ringkasan Fase 1 (Standar Workflow Bagian 18)

1. **Tujuan:** Melakukan pemeriksaan menyeluruh berbasis kode sumber terhadap arsitektur, backend Flask, 99 endpoint REST API + 23 route web, 26 tabel database MySQL, frontend lama (Jinja2, CSS, Vanilla JS, Chart.js, Three.js/WebGL), worker otomatisasi, keamanan, pengujian, technical debt, dan risiko migrasi sebelum merancang dan membangun frontend React modern.
2. **Analisis:** SAAS v3 memiliki backend Flask dan skema database MySQL yang sangat matang, bersih, modular, aman (RBAC + row-level scoping + CSRF + scrypt + atomic file-transaction hooks), dan teruji (148 pytest + 44 skenario browser pada baseline). Frontend saat ini menggunakan pola *hybrid server-shell + vanilla ES modules* yang merender seluruh DOM secara imperatif melalui helper `el()` di atas satu elemen `<div id="page"></div>`.
3. **File yang Dibuat (Output Fase 1):**
   - `documentation/modernization/PROJECT_AUDIT.md`
   - `documentation/modernization/API_INVENTORY.md`
   - `documentation/modernization/DATABASE_ANALYSIS.md`
   - `documentation/modernization/FEATURE_MAPPING.md`
   - `documentation/modernization/TECHNICAL_DEBT.md`
   - `documentation/modernization/RISK_ASSESSMENT.md`
4. **File yang Diubah:** Tidak ada (`0` file existing diubah atau dihapus).
5. **Implementasi:** Audit statis menyeluruh atas seluruh berkas Python, HTML/Jinja2, CSS, JavaScript, migrasi Alembic, skrip PowerShell, dokumentasi, serta pemeriksaan environment pengujian.
6. **Pengujian:** Pemeriksaan eksekusi `pytest` pada host Windows lokal dan analisis menyeluruh atas suite `tests/` serta artefak baseline `reports/pytest.xml` dan `reports/browser/hasil.json`.
7. **Hasil:** Seluruh komponen sistem terpetakan 100% akurat tanpa asumsi atau data fiktif. Ditemukan sejumlah poin arsitektural krusial (bootstrap token CSRF untuk SPA tanpa Jinja2, rotasi sesi pada login/ganti sandi, kebijakan `Content-Security-Policy` terhadap inline style, serta keharusan mempertahankan path URL berbahasa Indonesia karena disimpan langsung di kolom `notifications.link` oleh backend dan worker).
8. **Dokumentasi:** Enam dokumen audit disimpan terstruktur di `documentation/modernization/`.
9. **Daftar Masalah / Prasyarat Sebelum Implementasi:**
   - Virtual environment `.venv` dan berkas `.env` belum diinisialisasi pada mesin Windows ini (`SETUP.bat` belum dijalankan).
   - Diperlukan keputusan desain pada Fase 2 terkait mekanisme penyediaan token CSRF JSON (`GET /api/auth/csrf` atau header/payload sesi) agar SPA React dapat melakukan `POST /api/auth/login` tanpa bergantung pada `<meta name="csrf-token">` Jinja2.

---

## A. Audit Struktur Project & Teknologi

### 1. Peta Struktur Direktori Eksisting

```text
d:\SAAS\
├── application/                  # Paket utama aplikasi web Flask
│   ├── __init__.py               # Application factory (create_app), CSP & security headers, error handlers
│   ├── config.py                 # Konfigurasi berbasis environment (.env): Config & TestConfig
│   ├── extensions.py             # Inisialisasi SQLAlchemy (naming convention), Migrate, LoginManager, CSRFProtect
│   ├── permissions.py            # Matriks tunggal RBAC: 3 peran (admin, dosen, mahasiswa) & 33 permission
│   ├── commands.py               # Flask CLI: init-data, create-admin, seed-demo, user-count
│   ├── demo.py                   # Generator data contoh deterministik (admin.demo, 5 dosen, 44 mahasiswa, 8 kelas)
│   ├── forms/
│   │   └── __init__.py           # WTForms LoginForm (dipakai route legacy /login)
│   ├── models/                   # 26 model SQLAlchemy 2.0
│   │   ├── base.py               # Mixin Timestamps, helper fk() & one_of() CheckConstraint
│   │   ├── people.py             # User, UserPreference, Student, Lecturer
│   │   ├── academic.py           # Semester, Course, Class, Enrollment, Meeting, Attendance, GradeComponent,
│   │   │                         # ComponentScore, Assignment, Submission, Grade, GradeHistory, GradeScale
│   │   ├── messaging.py          # Alert, Notification, NotificationLog
│   │   ├── automation.py         # AutomationJob, AutomationLog, WorkerHeartbeat
│   │   └── system.py             # Import, ActivityLog, SystemSetting
│   ├── repositories/             # Layer query cakupan data & agregasi
│   │   ├── scope.py              # Pembatasan baris data per peran (admin / dosen / mahasiswa)
│   │   └── summary.py            # Query agregat presensi & tren pertemuan semester aktif
│   ├── routes/                   # 10 Flask Blueprints (9 REST API + 1 HTML Pages)
│   │   ├── identity.py           # /api/auth/*, /api/preferences, /api/profile/photo, /api/photos/*, /api/users*
│   │   ├── people.py             # /api/students*, /api/lecturers*
│   │   ├── academic.py           # /api/courses*, /api/semesters*, /api/classes*, /api/enrollments*
│   │   ├── activity.py           # /api/grades*, /api/imports*, /api/attendance*
│   │   ├── assignments.py        # /api/assignments*, /api/submissions/*/file
│   │   ├── communication.py      # /api/alerts*, /api/notifications*
│   │   ├── reporting.py          # /api/dashboard, /api/reports*
│   │   ├── automation.py         # /api/automation*
│   │   ├── system.py             # /api/logs, /api/settings*
│   │   ├── pages.py              # /login, /logout, /healthz, dan 20 route halaman HTML
│   │   └── serializers.py        # 18 fungsi serialisasi model -> dict JSON standar
│   ├── services/                 # 17 modul business logic murni
│   │   ├── academic.py, accounts.py, alerts.py, assignments.py, attendance.py, audit.py
│   │   ├── automation.py, backup.py, dashboard.py, exporting.py, gradebook.py, grading.py
│   │   └── imports.py, mailer.py, notifications.py, reports.py, settings.py, storage.py, tabular.py
│   ├── utils/
│   │   ├── api.py                # Decorator @endpoint, paginate(), download(), PAGE_QUERY
│   │   ├── clock.py              # Zona waktu tunggal Asia/Jakarta (WIB naive datetime) & semester_number()
│   │   ├── errors.py             # AppError (400), ValidationError (422), NotFound (404), Forbidden (403), Conflict (409)
│   │   └── validation.py         # Validator server-side: Str, Int, Dec, Bool, Date, Moment, Clock, Choice, ListOf
│   ├── templates/                # 8 template Jinja2 (document, base, login, dashboard, resource, error, _icons, _logo)
│   └── static/                   # Aset statis frontend lama
│       ├── css/                  # base.css, layout.css, components.css, pages.css
│       ├── fonts/                # jakarta.woff2 (Plus Jakarta Sans variable 200..800)
│       ├── images/               # icon.svg, campus-day.webp, campus-night.webp, campus-depth.webp
│       ├── vendor/               # three.bundle.js (Three.js 0.188.0 custom), chart.min.js (Chart.js 4.6.4)
│       └── js/                   # main.js, login.js, theme.js + core/ (11), dashboards/ (4), features/ (6), pages/ (20), scenes/ (3)
├── automation/                   # Proses worker latar belakang terpisah
│   ├── worker.py                 # Entry point worker (python -m automation.worker), MySQL GET_LOCK, heartbeat
│   ├── scheduler.py              # APScheduler BlockingScheduler + ScheduleSync (sinkronisasi DB tiap 10 detik)
│   ├── runner.py                 # Eksekutor job serial (threading.Lock), retry, catchup, idle log pruning
│   └── jobs/                     # 8 background jobs (academic.py, files.py, reporting.py, system.py)
├── database/migrations/          # Konfigurasi Alembic & 2 revisi migrasi (e81f57c4ca98, 9fbd34849a62)
├── contoh/                       # Sampel CSV pembacaan otomatis: nilai-INF306-A.csv, presensi-INF306-A.csv
├── documentation/                # Dokumentasi SRS, Arsitektur, API, ERD, UML, DFD, Otomatisasi, Security, User Manual
├── drawio/                       # Generator Python & ekspor SVG/PNG/PDF untuk 10 diagram sistem (SAAS-D01..D10)
├── reports/                      # Hasil pengujian baseline (pytest.xml, TEST_REPORT.md, browser/hasil.json & 31 PNG)
├── scripts/                      # Skrip operasional PowerShell & Python (setup, start, start-worker, update, backup, docs)
├── tests/                        # 7 modul pytest + browser_check.py (Playwright)
├── index.html                    # Pratinjau statis halaman login di root folder (dibuat 26 Des 2026 22:34)
├── run.py                        # Entry point server web (Flask debug atau Waitress 8 threads)
├── requirements.txt              # Dependensi runtime Python
├── requirements-dev.txt          # Dependensi testing & dev Python
├── SETUP.bat / START.bat / UPDATE.bat
└── .env.example / pytest.ini / README.md
```

### 2. Entry Points & Konfigurasi Runtime

| Komponen | Entry Point | Server / Runner | Konfigurasi Utama |
|---|---|---|---|
| Web Server (Prod/Local) | `python run.py` (`START.bat`) | Waitress WSGI (`threads=8`) pada `APP_HOST:APP_PORT` (`127.0.0.1:5000`) | `application/config.py` (`Config`) |
| Web Server (Debug) | `python run.py --debug` | Flask Werkzeug dev server | `debug=True` |
| Background Worker | `python -m automation.worker` (`scripts/start-worker.ps1`) | APScheduler `BlockingScheduler` (`Asia/Jakarta`) | Single-instance via MySQL `GET_LOCK('saas_worker:<db>', 0)` |
| Flask CLI | `flask --app run <command>` | Click CLI (`init-data`, `create-admin`, `seed-demo`) | `application/commands.py` |
| Pembaruan Skema | `UPDATE.bat` -> `scripts/update.py` | Backup ZIP otomatis + `flask db upgrade` + `init-data` | `database/migrations/` |

### 3. Daftar Dependency Eksisting

- **Backend Runtime (`requirements.txt`):**
  - Web & Auth: `Flask==3.1.*`, `Flask-Login==0.6.3`, `Flask-WTF==1.2.*`, `waitress==3.0.*`
  - ORM & DB: `SQLAlchemy==2.0.*`, `Flask-SQLAlchemy==3.1.*`, `Flask-Migrate==4.1.*`, `PyMySQL==1.1.*`, `cryptography>=43`
  - Otomatisasi & Waktu: `APScheduler==3.11.*`, `tzdata`, `python-dotenv==1.*`
  - Pemrosesan Berkas & Laporan: `pandas==2.2.*`, `numpy>=1.26,<2.3`, `openpyxl==3.1.*`, `reportlab==4.*`, `Pillow>=10.3`
- **Testing & Dev (`requirements-dev.txt`):** `pytest==8.*`, `playwright`, `aiosmtpd==1.4.*`, `pypdf`
- **Vendor Frontend (`application/static/vendor/`):**
  - `three.bundle.js` (597 KB — bundle kustom Three.js `0.188.0`, hanya mengekspor kelas yang dipakai)
  - `chart.min.js` (225 KB — Chart.js `4.6.4`)
  - `jakarta.woff2` (26 KB — Plus Jakarta Sans variable font)

---

## B. Audit Backend Flask

### 1. Pola Arsitektur Backend
Backend menerapkan **Layered Architecture** yang sangat disiplin:
1. **HTTP & Contract Layer (`application/routes/` + `application/utils/api.py`):**
   - Seluruh 99 endpoint REST dibungkus decorator `@endpoint(summary, permission, body, query, status, public)`.
   - Decorator menangani: pengecekan autentikasi (`401`), pengecekan `must_change_password` (`403`), otorisasi permission (`403`), validasi payload JSON/query string (`422`), pembungkusan respons standar `{"data": ..., "meta": ...}`, serta **satu `db.session.commit()` atomik di akhir request**.
   - Metadata `wrapper.api` dipakai langsung oleh `scripts/generate_docs.py` dan `tests/test_access.py` untuk mengaudit keamanan seluruh endpoint secara otomatis.
2. **Row-Level Authorization / Scope Layer (`application/repositories/scope.py`):**
   - Membatasi query SQLAlchemy berdasarkan peran pengguna yang login:
     - `admin`: seluruh baris.
     - `dosen`: hanya kelas yang diampu (`Class.lecturer_id`), peserta di kelas tersebut, pertemuan/tugas/alert/berkas di kelas tersebut, serta foto profil mahasiswa di kelasnya.
     - `mahasiswa`: hanya dirinya sendiri (`Student.user_id`), pendaftaran kelasnya, tugas non-draf di kelasnya, alert miliknya, serta foto profil dirinya dan dosen pengampunya.
   - Akses ke ID di luar cakupan selalu mengembalikan `404 NotFound` (bukan `403`) melalui `scope.get()` untuk mencegah enumerasi ID lintas pengguna.
3. **Business Logic Layer (`application/services/`):**
   - **Perhitungan Nilai (`grading.py`):** Setiap kelas memiliki `GradeComponent` dengan total bobot wajib `100%`. Komponen dapat diisi manual (`ComponentScore`) ATAU dihitung otomatis dari `Assignment` pertemuan (tidak pernah keduanya sekaligus sehingga bebas penghitungan ganda). Nilai komponen yang belum diisi mempertahankan `final_score = None` (tidak pernah dianggap `0`).
   - **Perhitungan Kehadiran (`attendance.py` & `repositories/summary.py`):** Satu rumus tunggal di seluruh sistem (`present * 100 / held` untuk pertemuan berstatus `berlangsung` dengan `date <= today()`). Perbandingan batas risiko menggunakan aritmetika integer/Decimal tanpa pembulatan dini (`present * 100 < limit * held`), sehingga `7496/10000` (`74,96%`) tetap terdeteksi di bawah batas `75%` meskipun tampil `75,0%`.
   - **Siklus Alert & Notifikasi (`alerts.py`, `notifications.py`, `mailer.py`):** Deduplikasi berbasis `open_key` unik di database, eskalasi prioritas (`information` -> `warning` -> `critical`), masa jeda (*suppression*) pasca-penyelesaian manual (`system.suppress_hours`, default 24 jam), penutupan otomatis menjadi catatan `recovery` saat kondisi pulih, pembuatan notifikasi `in_app` dan antrean `email` dengan klaim atomik `claimed_until` dan *exponential backoff* (`5, 10, 20, 40` menit).
   - **Penyimpanan Berkas Transaksional (`storage.py`):** Berkas disimpan di luar folder statis (`data/foto`, `data/pengumpulan`, `data/masuk`, `data/selesai`, `data/gagal`, `data/laporan`). Event listener SQLAlchemy `after_commit` dan `after_rollback` memastikan berkas lama baru dihapus setelah transaksi DB sukses, dan berkas baru dibersihkan bila transaksi DB gagal/rollback. Foto ditulis ulang menjadi JPEG `512x512` tanpa metadata EXIF menggunakan Pillow; lampiran tugas divalidasi berdasarkan *magic bytes* (`SIGNATURES`) dan struktur ZIP untuk `.docx/.xlsx/.pptx`.
   - **Export & Import (`exporting.py`, `reports.py`, `imports.py`, `gradebook.py`, `tabular.py`):** Mendukung ekspor PDF (ReportLab landscape A4) dan Excel (OpenPyXL dengan proteksi *CSV/Excel Formula Injection* untuk sel berawalan `=`, `+`, `-`, `@`, `\t`, `\r`). Import mendukung alur 2 langkah di web (`validated` -> `committed`) dan alur 1 langkah otomatis via folder `data/masuk` oleh worker.

### 2. Autentikasi, Sesi, RBAC, Keamanan & Middleware
- **Password & Lockout:** Hash `scrypt` Werkzeug (`generate_password_hash`), minimal 10 karakter kombinasi huruf dan angka, *dummy hash verification* untuk mencegah *timing username enumeration*, serta penguncian akun 15 menit setelah 5 kali gagal login berturut-turut.
- **Manajemen Sesi:** Cookie sesi Flask (`HttpOnly=True`, `SameSite="Lax"`, `Secure` via `.env`, masa berlaku 8 jam). Identitas sesi memuat `f"{user.id}:{user.session_version}"`; setiap perubahan/reset kata sandi menaikkan `session_version` sehingga seluruh sesi aktif di perangkat lain otomatis gugur. Saat login dan ganti sandi, `begin_session()` memanggil `session.clear()` untuk mencegah *session fixation*.
- **CSRF Protection:** `Flask-WTF` (`CSRFProtect`) aktif global pada semua request mutasi (`POST`, `PUT`, `DELETE`), termasuk `POST /api/auth/login`, dengan `WTF_CSRF_TIME_LIMIT = None` (mengikuti umur sesi).
- **CORS:** Tidak menggunakan `Flask-CORS` karena aplikasi dirancang berjalan satu origin (*same-origin*).
- **Security Headers (`after_request`):**
  - `Content-Security-Policy`: `default-src 'self'; img-src 'self' data: blob:; style-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: same-origin`
  - `Cache-Control: no-store` (untuk seluruh endpoint non-static, kecuali `/api/photos/<id>` yang memakai `private, max-age=86400`).
- **Error Handling:** Terstandarisasi untuk path `/api/*` menjadi `{"error": {"code": "...", "message": "...", "fields": {...}}}` dengan rollback otomatis `db.session.rollback()` dan pencatatan error `500` ke tabel `activity_logs` serta `logs/web.log`.

### 3. Background Worker & APScheduler (`automation/`)
- Proses terpisah dari web server (`python -m automation.worker`).
- Menjamin *single active worker* melalui MySQL `GET_LOCK('saas_worker:<db_name>', 0)` yang dicek ulang setiap 15 detik bersamaan dengan penulisan `worker_heartbeats`.
- Menyinkronkan perubahan tabel `automation_jobs` ke APScheduler setiap 10 detik tanpa restart worker, dan menguras antrean manual/retry/catchup setiap 5 detik.
- Saat startup, `runner.recover()` menutup eksekusi berstatus `running` yang terputus dan menjadwalkan *catchup* untuk job harian yang terlewat pada hari yang sama.
- **Delapan Job Terdaftar:**
  1. `attendance_check` (harian `08:00`) — Cek batas kehadiran & buat/pulihkan alert.
  2. `alert_check` (interval `15` menit) — Cek kehadiran, nilai gagal, dan pertemuan lewat tanpa presensi.
  3. `file_import` (interval `1` menit) — Proses berkas `.xlsx`/`.csv` di `data/masuk` (dengan waktu tenang 3 detik) dan terbitkan laporan PDF/Excel otomatis.
  4. `assignment_reminder` (harian `07:00`) — Kirim pengingat in-app H-24 jam untuk mahasiswa yang belum mengumpulkan tugas aktif.
  5. `email_dispatch` (interval `5` menit) — Kirim antrean email & retry eksponensial via SMTP.
  6. `daily_report` (harian `17:00`) — Buat PDF `reports/daily/laporan-harian-YYYYMMDD.pdf` & beri tahu admin.
  7. `health_check` (interval `5` menit) — Cek latensi MySQL, sisa disk (`system.disk_min_gb`), dan koneksi SMTP.
  8. `backup` (harian `23:00`) — Buat arsip ZIP konsisten (`REPEATABLE READ`) berisi JSON 26 tabel + berkas foto/pengumpulan + verifikasi SHA-256 + rotasi retensi (`system.backup_keep`).

---

## C. Ringkasan Audit API

Inventaris lengkap tersedia pada dokumen [API_INVENTORY.md](./API_INVENTORY.md):
- **99 Endpoint REST API (`/api/*`)** tersebar di 9 Blueprint (`identity`, `people`, `academic`, `activity`, `assignments`, `communication`, `reporting`, `automation`, `system`).
- **23 Route Non-API (`pages.bp`)** mencakup `/login` (`GET`, `POST`), `/logout` (`POST`), `/healthz` (`GET`), dan 20 route halaman HTML.
- Seluruh kontrak respons sudah konsisten (`{"data": ...}` dan opsional `"meta"` untuk paginasi/konteks tambahan), kecuali endpoint unduhan berkas biner (`.pdf`, `.xlsx`, lampiran tugas, dan foto profil JPEG).

---

## D. Audit Frontend Lama

### 1. Arsitektur UI & Template
- **Server Shell Minimalis:** Jinja2 hanya merender kerangka luar (`document.html`, `base.html`, `login.html`, `error.html`), menyuntikkan `<meta name="csrf-token">`, atribut `<html data-theme="..." data-motion="..." data-role="...">`, menu sidebar berdasarkan permission, dan `data-user` + `data-script` + `data-id` pada `<body>`.
- **Dynamic Page Mounting (`static/js/main.js`):** Mengimpor modul `./pages/${document.body.dataset.script}.js` secara dinamis dan merender hasilnya ke `<div id="page"></div>` menggunakan DOM factory bebas-XSS `el()` (`core/dom.js`).

### 2. Sistem Desain & CSS Eksisting (`static/css/`)
- Menggunakan fungsi CSS modern `light-dark()` dengan 3 mode tema (`sistem`, `terang`, `gelap`) dan 3 tingkat animasi (`aktif`, `minimal`, `nonaktif`, selalu menghormati `prefers-reduced-motion: reduce`).
- Memiliki **identitas aksen warna per peran**:
  - `admin`: Emerald / Forest & Charcoal (`#0b6b4f`)
  - `dosen`: Ocean Blue & Teal (`#0f5c86`)
  - `mahasiswa`: Fresh Green, Mint & Warm Paper (`#13764a`)
- Tabel otomatis berubah menjadi tumpukan kartu (*stacked cards* dengan `td::before { content: attr(data-label) }`) pada viewport `<= 720px`, dan sidebar berubah menjadi *slide-over drawer* pada viewport `<= 1080px`.

### 3. Komponen Interaktif Khusus yang Wajib Dipertahankan Saat Migrasi React
1. **Global Search (`core/shell.js`):** Pencarian lintas kelas, mahasiswa, dosen, dan mata kuliah sesuai hak akses dengan navigasi keyboard `ArrowUp`/`ArrowDown`/`Escape`.
2. **Notification Polling, WebAudio Alarm & Browser Notification (`core/notify.js`):** Polling `/api/notifications/poll?after=<lastId>` dengan sinkronisasi `localStorage` antar-tab supaya dua tab tidak membunyikan alarm ganda, nada WebAudio (`triangle` oscillator 2 nada untuk `warning`, 3 nada untuk `critical`), dan Desktop `Notification` saat tab tersembunyi.
3. **Interactive Photo Cropper (`features/photo.js`):** Pemotong foto persegi `512x512` berbasis `<canvas>` dengan drag kursor, kontrol keyboard panah, dan slider zoom `1x..3x` sebelum diunggah ke `PUT /api/profile/photo`.
4. **Grade Sheet & Dynamic Weight Bar (`features/grades.js`):** Tabel input nilai per kelas dengan deteksi baris kotor (*dirty guard* `beforeunload`), pemisah koma desimal Indonesia, penguncian komponen yang dihitung dari tugas, modal editor komposisi nilai *real-time* (wajib total `100%`), dan dialog riwayat perubahan nilai.
5. **Attendance Roster Sheet (`features/roster.js`):** Segmented radio (`Hadir`, `Izin`, `Sakit`, `Alpa`), input jam hadir otomatis/manual untuk status `hadir`, input keterangan untuk `izin`/`sakit`, tombol *"Tandai sisanya hadir"*, filter cepat client-side (pencarian, status, angkatan), serta *dirty guard*.
6. **Two-Step File Import Dialogs (`features/files.js` & `pages/students.js`):** Drag-and-drop berkas `.xlsx`/`.csv`, pratinjau jumlah baris valid & daftar error per baris sebelum tombol *Commit* ditekan, serta unduh laporan hasil pemrosesan (PDF/Excel).
7. **Micro-Celebration Confetti (`core/celebrate.js`):** Efek konfeti ringan 1,3 detik khusus peran mahasiswa ketika `motion === 'aktif'` saat berhasil mengumpulkan tugas.

### 4. Audit Implementasi Three.js & WebGL Eksisting (`static/js/scenes/`)
- **Halaman Login (`scenes/campus.js` + `images/campus-*.webp`):**
  - **Penting:** Halaman login saat ini **bukan** menggunakan Three.js, melainkan **raw WebGL 1.0 fragment shader** dengan 4 langkah *depth-map parallax displacement* di atas ilustrasi gedung kampus beratap joglo (`campus-day.webp` untuk mode terang, `campus-night.webp` untuk mode gelap, dan `campus-depth.webp` sebagai peta kedalaman).
  - Dibatasi 30 FPS, mengikuti gerakan pointer + gerak napas sinusoidal saat `motion === 'aktif'`, dan otomatis fallback ke elemen `<img>` biasa bila WebGL mati atau `motion === 'nonaktif'`.
- **Hero Dashboard Administrator (`scenes/bars.js` + `scenes/stage.js`):**
  - Menggunakan **Three.js 0.188.0** (`WebGLRenderer` low-power, pixelRatio maks `1.5`, `ACESFilmicToneMapping`, `RoomEnvironment` PMREM).
  - Menampilkan **kehadiran aktual per kelas** (`attendance.classes`, maksimal 12 kelas) sebagai **balok kaca 3D** (`MeshPhysicalMaterial` dengan `clearcoat: 1`) berwarna sesuai zona (`aman` hijau, `mendekati` kuning, `kurang` merah), bidang horizontal transparan penanda batas kehadiran (`threshold%`), partikel debu halus (`addDust`), kilau cahaya berjalan setiap 7 detik, proyeksi label persentase & kode kelas ke overlay DOM, *raycasting* hover untuk menampilkan tooltip detail risiko kelas, klik balok untuk navigasi ke `/kelas/<id>`, serta tombol *Jeda/Putar animasi* yang tersinkron ke `PUT /api/preferences`.
  - Hanya dirender saat elemen terlihat (`IntersectionObserver`) dan tab aktif (`visibilitychange`), serta otomatis fallback ke grafik batang 2D (`.flat-bars`) apabila WebGL2 tidak tersedia, terjadi `webglcontextlost`, atau jumlah kelas `> 12`.

---

## E. Ringkasan Audit Database

Analisis lengkap tersedia pada dokumen [DATABASE_ANALYSIS.md](./DATABASE_ANALYSIS.md):
- Terdiri dari **26 tabel MySQL InnoDB (`utf8mb4`)** yang dikelola melalui 2 revisi migrasi Alembic (`e81f57c4ca98` dan `9fbd34849a62`).
- Integritas referensial sangat kuat: menggunakan `RESTRICT` pada seluruh relasi riwayat akademik, `CASCADE` pada preferensi/komponen kelas/log anak, dan `SET NULL` pada kolom jejak aktor pengguna (`updated_by`, `recorded_by`, `changed_by`, dll.).
- Tidak diperlukan perubahan skema database untuk memulai modernisasi frontend React.

---

## F. Audit Pengujian (Testing)

### 1. Inventaris Test Eksisting
| Kelompok Uji | Lokasi Berkas | Jumlah Test | Cakupan Utama | Status Baseline (`reports/`) |
|---|---|---|---|---|
| Unit Tests | `tests/test_unit.py` | 12 fungsi (27 kasus parameter) | Rumus nilai akhir, batas huruf, persentase kehadiran tanpa pembulatan, semester tempuh, backoff email, validator server, matriks RBAC | PASSED |
| Access & Security | `tests/test_access.py` | 16 fungsi (17 kasus) | Login, hash `scrypt`, lockout 5x, gugur sesi saat ganti sandi/nonaktif, wajib ganti sandi sementara, uji seluruh >90 endpoint menolak anonim (401) & lintas peran (403), isolasi cakupan dosen/mahasiswa, CSRF, SQLi, XSS/CSP, open-redirect | PASSED |
| Academic & Reports | `tests/test_academic.py` | 19 fungsi | CRUD master akademik, proteksi hapus data ber-riwayat (409), kuota & duplikasi KRS, hitung nilai, rekap presensi, import Excel 2 langkah, tolak berkas palsu, ekspor 6 laporan PDF/XLSX, anti formula injection, akurasi angka dashboard | PASSED |
| Assignments & Composition | `tests/test_assignments.py` | 21 fungsi (27 kasus) | Komposisi per kelas 100%, hitung nilai dari tugas pertemuan, larangan isi ganda manual+tugas, riwayat nilai, visibilitas draf, pengumpulan teks/link/berkas, validasi signature berkas, batas waktu terlambat, pengingat H-24 deduplikasi, alert nilai gagal & pulih | PASSED |
| Gradebook & Worker Files | `tests/test_files.py` | 9 fungsi | Pembacaan CSV/XLSX oleh worker dari `data/masuk`, sel kosong != nol, alert kehadiran dari berkas, isolasi berkas rusak ke `data/gagal`, unggah berkas per kelas 2 langkah, unduh laporan pemrosesan | PASSED |
| Profile, Photo & Inbox | `tests/test_profile.py` | 10 fungsi (14 kasus) | Unggah/potong/hapus foto 512x512, tolak SVG/GIF/kecil/>3MB, izin lihat foto per cakupan, foto ikut backup, preferensi tema/animasi/suara per peran, kelola notifikasi & bulk delete, konsistensi persentase lintas halaman | PASSED |
| Automation, SMTP & Backup | `tests/test_automation.py` | 17 fungsi | Deduplikasi & eskalasi alert, siklus ack/resolve/suppress, retry email & uji SMTP lokal (`aiosmtpd`), idempotensi jadwal, retry job gagal -> alert critical -> recovery, antrean manual web -> worker, `ScheduleSync`, kunci `SingleInstance` 2 proses nyata, laporan harian PDF, backup & restore checksum SHA-256 | PASSED |
| **Total Pytest** | `tests/test_*.py` | **148 kasus uji** | Backend, API, DB, Worker, Security | **148 PASSED, 0 FAILED** |
| Browser E2E | `tests/browser_check.py` | **44 skenario** | Login, 9 ukuran layar responsif x 3 peran x 2 tema, scene 3D & fallback non-WebGL, reduced-motion, CRUD, import, nilai, presensi, alert, worker, laporan, global search, alarm suara, performa API & DOM | **44 PASSED, 0 FAILED** |

### 2. Hasil Percobaan Eksekusi Test pada Lingkungan Saat Ini
- Pemeriksaan dilakukan pada host Windows saat ini:
  - `python --version` mendeteksi **Python 3.13.5** global dengan `pytest 9.2.0`.
  - Folder virtual environment `d:\SAAS\.venv` dan berkas konfigurasi `d:\SAAS\.env` **belum tersedia** (`SETUP.bat` belum dijalankan pada mesin ini), dan paket `sqlalchemy`/`flask` tidak terpasang di Python global sehingga `python -m pytest` berhenti pada tahap koleksi (`ModuleNotFoundError: No module named 'sqlalchemy'`).
  - Sesuai aturan Fase 1 (*"Jangan mengubah atau menghapus file apa pun selama audit"*), pembuatan `.venv` dan `.env` sengaja ditunda hingga tahap setup implementasi disetujui.

### 3. Analisis Gap Pengujian & Potensi Regresi Saat Upgrade ke React
1. **Ketergantungan `tests/browser_check.py` pada Selektor DOM Lama:** Skrip Playwright existing menunggu selector `#page > *:not([aria-busy])`, `.scene canvas`, `.scene-label.name`, `#search-results a`, `#import-file`, serta pemanggilan `import('/static/js/core/notify.js')` di dalam browser. Diperlukan suite pengujian frontend baru (Vitest + React Testing Library + Playwright khusus React) tanpa merusak `pytest` backend.
2. **Pengujian Alur CSRF pada Klien SPA Murni:** `tests/conftest.py` mematikan CSRF (`WTF_CSRF_ENABLED = False`) pada hampir semua test API dan hanya mengujinya di satu fungsi `test_csrf_menolak_permintaan_tanpa_token`. Saat React berkomunikasi dengan Flask di mana CSRF aktif penuh, alur rotasi token CSRF sebelum dan sesudah login/logout/ganti kata sandi wajib diuji secara eksplisit di Vitest dan Playwright E2E.
3. **Pengujian Pembersihan Memori WebGL pada Navigasi SPA:** Di arsitektur MPA lama, berpindah dari `/login` ke `/` atau dari `/` ke `/mahasiswa` memuat ulang dokumen HTML sehingga konteks WebGL otomatis dibersihkan browser. Di React SPA, perpindahan route tanpa `dispose()` eksplisit pada geometry, material, texture, PMREM, dan event listener akan memicu kebocoran memori GPU dan `webglcontextlost`.
