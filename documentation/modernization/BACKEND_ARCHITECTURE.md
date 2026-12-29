# BACKEND ARCHITECTURE & SPA COMPATIBILITY PLAN

**Fase:** FASE 2 — Perancangan Arsitektur Baru  
**Prinsip Utama:** Pertahankan 100% stack, struktur layanan, database, worker, dan seluruh 99 endpoint REST API existing; hanya tambahkan penyesuaian minimal yang bersifat *non-breaking* untuk mendukung klien SPA React.

---

## 1. Diagram 3: Backend & Worker Architecture

```mermaid
flowchart TB
    subgraph HTTP["HTTP Entry & Middleware - application/__init__.py"]
        Req["Incoming Request\n/api/* atau /healthz"]
        CSRF["Flask-WTF CSRFProtect\nValidasi Header X-CSRFToken"]
        LoginMgr["Flask-Login Session Loader\nVerifikasi id:session_version & is_enabled"]
        Headers["after_request Security Headers\nCSP, X-Frame-Options, nosniff, no-store"]
        ErrHandler["Global Error Handlers\nRollback DB + JSON {error: {code, message, fields}}"]
    end

    subgraph API["Blueprint & Contract Layer - application/routes/ + utils/api.py"]
        Dec["Decorator @endpoint()\n1. Cek Auth (401)\n2. Cek must_change_password (403)\n3. Cek Permission RBAC (403)\n4. Validasi JSON Body & Query (422)"]
        BPs["9 REST Blueprints\nidentity, people, academic, activity,\nassignments, communication, reporting, automation, system"]
        Ser["serializers.py\n18 Deterministic JSON Serializers"]
        Commit["Single Atomic Commit\ndb.session.commit() + JSON {data, meta}"]
    end

    subgraph Domain["Domain Services & Repositories"]
        Services["17 Service Modules - application/services/\naccounts, academic, grading, gradebook, assignments,\nattendance, alerts, notifications, dashboard, reports,\nexporting, imports, automation, settings, storage, backup, audit"]
        Repos["Repositories - application/repositories/\nscope.py (Filter Cakupan Admin/Dosen/Mahasiswa)\nsummary.py (Agregasi Kehadiran & Tren)"]
        FileHooks["Transactional File Hooks - storage.py\nafter_commit -> hapus berkas lama\nafter_rollback -> bersihkan berkas baru"]
    end

    subgraph AsyncWorker["Separated Worker Process - automation/"]
        Lock["SingleInstance Lock\nMySQL GET_LOCK('saas_worker:<db>', 0)"]
        Beat["Heartbeat Loop (15s)\nworker_heartbeats"]
        Sync["ScheduleSync (10s)\nautomation_jobs -> APScheduler"]
        Drain["Queue Drain (5s) & Serial Runner\nthreading.Lock + Retry + Recovery"]
    end

    subgraph DB["Persistence"]
        MySQL[("MySQL 8 / MariaDB\n26 Tabel InnoDB")]
        Disk[("Filesystem\ndata/, reports/daily/, backups/, logs/")]
    end

    Req --> CSRF --> LoginMgr --> Dec --> BPs --> Services
    Services --> Repos --> MySQL
    Services --> FileHooks --> Disk
    BPs --> Ser --> Commit --> Headers
    Services -. "AppError / IntegrityError / Exception" .-> ErrHandler

    Lock --> Beat --> MySQL
    Sync --> MySQL
    Drain --> Services
```

---

## 2. Komponen Backend yang Dipertahankan Tanpa Perubahan Logika

| Modul Backend | Lokasi | Keputusan | Alasan |
|---|---|---|---|
| **Application Factory & Extensions** | `application/__init__.py`, `extensions.py`, `config.py` | **Pertahankan** | Konfigurasi database, session cookie `HttpOnly`/`SameSite=Lax`, logging rotasi, dan error handler sudah solid. |
| **RBAC Permission Matrix** | `application/permissions.py` | **Pertahankan 100%** | Matriks 3 peran & 33 permission sudah tunggal dan diuji otomatis terhadap seluruh endpoint di `tests/test_access.py`. |
| **Row-Level Data Scoping** | `application/repositories/scope.py`, `summary.py` | **Pertahankan 100%** | Menjamin isolasi data dosen (kelasnya) dan mahasiswa (dirinya sendiri) serta konsistensi rumus kehadiran lintas halaman. |
| **Models & Migrations** | `application/models/*.py`, `database/migrations/` | **Pertahankan 100%** | Seluruh 26 tabel, CheckConstraint, UniqueConstraint, dan ForeignKey sudah memenuhi semua kebutuhan fitur. |
| **17 Domain Services** | `application/services/*.py` | **Pertahankan 100%** | Seluruh aturan bisnis akademik, perhitungan nilai desimal `ROUND_HALF_UP`, ekspor PDF/XLSX, import 2 langkah, alert deduplication, dan backup SHA-256 tetap menjadi sumber kebenaran tunggal. |
| **99 Endpoint REST Existing & Serializers** | `application/routes/*.py` | **Pertahankan 100%** | Tidak ada endpoint yang dihapus, tidak ada URL yang diubah, dan tidak ada nama field JSON di `serializers.py` yang diganti. |
| **Worker & 8 Background Jobs** | `automation/*.py`, `automation/jobs/*.py` | **Pertahankan 100%** | Mekanisme `GET_LOCK`, `ScheduleSync`, `run_key` unik, dan pemrosesan folder `data/masuk` sudah tahan gangguan (*crash-resilient*). |

---

## 3. Penyesuaian Minimal Backend (*Additive & Non-Breaking*) untuk Mendukung React SPA

Hasil audit Fase 1 menemukan **dua** kebutuhan teknis spesifik agar SPA React yang terpisah dari Jinja2 dapat berjalan mulus dan aman tanpa melanggar aturan keamanan Flask:

### A. Endpoint Bootstrap Token CSRF (`GET /api/auth/csrf`)
- **Masalah Hasil Audit (`TD-07`):** Di arsitektur lama, token CSRF hanya bisa diperoleh dengan memuat halaman HTML Jinja2 yang memiliki `<meta name="csrf-token" content="{{ csrf_token() }}">`. Selain itu, `begin_session()` pada `POST /api/auth/login` dan `PUT /api/auth/password` memanggil `session.clear()`, sehingga token CSRF sesi sebelumnya langsung tidak berlaku.
- **Solusi Minimal & Aman:** Menambahkan **satu** endpoint *read-only* di `application/routes/identity.py`:
  - `GET /api/auth/csrf` (`@endpoint("Token CSRF untuk sesi saat ini", public=True)`)
  - Memanggil `flask_wtf.csrf.generate_csrf()` dan mengembalikan `{"data": {"csrf_token": "<token>"}}` dengan header `Cache-Control: no-store` (yang sudah dipasang otomatis oleh `security_headers` di `application/__init__.py`).
- **Dampak pada Pengujian Existing:** **Nol regresi.** `tests/test_access.py` secara eksplisit mengabaikan endpoint dengan `meta["public"] == True` saat menguji penolakan 401 anonim, dan seluruh 99 endpoint lama tetap bekerja persis seperti semula.

### B. Penyajian Production Build SPA & Kebijakan Header CSP (`TD-08`)
- **Mode Development:** Vite Dev Server (`:5173`) menyajikan `frontend/index.html` dan mem-proxy `/api/*` serta `/healthz` ke Flask (`:5000`). Tidak ada perubahan route HTML Flask yang dibutuhkan sehingga frontend lama pada `:5000` tetap dapat dibuka berdampingan untuk verifikasi paritas fitur!
- **Mode Production:**
  - **Opsi Utama (Direkomendasikan — Reverse Proxy Satu Origin):** Nginx menyajikan hasil build statis `frontend/dist/` dan mem-proxy `/api/*` serta `/healthz` ke Waitress (`127.0.0.1:5000`). Header CSP pada Nginx untuk dokumen HTML SPA diatur menjadi:
    `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`
    (Mengizinkan `style-src 'unsafe-inline'` agar positioning dinamis Motion, Recharts, TanStack Table, dan Drei `<Html>` tidak diblokir, sambil mempertahankan `script-src 'self'` yang ketat terhadap XSS).
  - **Opsi Fallback Mandiri Windows (Tanpa Nginx Lokal):** Bila `frontend/dist/index.html` tersedia dan operator menjalankan `START.bat` langsung di Windows lokal tanpa memasang Nginx, `application/routes/pages.py` dapat menyajikan aset build `frontend/dist/` secara opsional ketika `SERVE_REACT_BUILD=true` di `.env` (dengan penyesuaian `style-src` yang sama), sementara mode default tetap menjaga kompatibilitas penuh dengan seluruh `pytest` existing.

---

## 4. Transaksi Database, Konkurensi & Integritas Berkas

Seluruh jaminan transaksional backend dipertahankan tanpa modifikasi:
1. **Satu Request = Satu Transaksi DB:** Decorator `@endpoint` melakukan `db.session.commit()` hanya bila view selesai tanpa exception; setiap `AppError`, `CSRFError`, `IntegrityError`, atau `Exception` otomatis menjalankan `db.session.rollback()`.
2. **Row-Level Locking (`SELECT ... FOR UPDATE`):**
   - `academic.enroll()`: Mengunci baris `Class` agar pendaftaran konkuren tidak pernah melampaui `capacity`.
   - `grading.recalculate()` & `assignments.save()`: Mengunci baris `Class` agar dua perubahan nilai/komposisi bersamaan tidak saling menimpa `Grade.final_score`.
   - `assignments.submit()`: Mengunci baris `Submission` agar unggahan ganda mahasiswa tidak merusak berkas pengumpulan.
   - `notifications._claim()`: Menggunakan klaim atomik `UPDATE ... WHERE status IN ('pending','retrying') AND (claimed_until IS NULL OR claimed_until < now)` agar email tidak pernah terkirim dua kali.
3. **Sinkronisasi Berkas dengan Transaksi (`services/storage.py`):** Event SQLAlchemy `after_commit` menghapus foto/lampiran lama yang diganti, sedangkan `after_rollback` menghapus berkas baru yang terlanjur ditulis apabila transaksi database gagal.
