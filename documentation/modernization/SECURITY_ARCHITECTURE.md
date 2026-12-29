# SECURITY ARCHITECTURE — SMART ACADEMIC AUTOMATION SYSTEM (SAAS)

**Fase:** FASE 2 — Perancangan Arsitektur Baru  
**Prinsip Utama:** *Defense in Depth* — Frontend React hanya mengatur kenyamanan navigasi UI, sementara seluruh penegakan autentikasi, CSRF, RBAC, isolasi cakupan data baris, dan validasi berkas tetap diverifikasi penuh di backend Flask.

---

## 1. Diagram 6: Authentication, Session & CSRF Rotation Flow

```mermaid
sequenceDiagram
    autonumber
    actor User as Pengguna
    participant SPA as React SPA (Memory Store)
    participant Flask as Flask Identity Blueprint
    participant DB as MySQL (users & activity_logs)

    Note over SPA,Flask: 1. Inisialisasi Aplikasi
    SPA->>Flask: GET /api/auth/me (dengan Cookie Sesi bila ada)
    alt Belum Login
        Flask-->>SPA: 401 { error: { code: "unauthorized" } }
        SPA->> SPA: Arahkan ke /login
    end

    Note over User,DB: 2. Proses Login & Pencegahan Session Fixation
    User->>SPA: Isi Username & Kata Sandi -> Klik Masuk
    SPA->>Flask: GET /api/auth/csrf
    Flask-->>SPA: 200 { data: { csrf_token: "T_anon" } }
    SPA->>Flask: POST /api/auth/login (X-CSRFToken: "T_anon", JSON credentials)
    Flask->>DB: Cek user, locked_until, scrypt hash (dummy hash bila user tidak ada)

    alt Gagal Login (5x Gagal -> Kunci 15 Menit)
        Flask->>DB: Tambah failed_logins + catat activity_logs (commit)
        Flask-->>SPA: 400 { error: { message: "Nama pengguna atau kata sandi salah." } }
    else Login Berhasil
        Flask->>Flask: session.clear() -> login_user(user) (Cookie HttpOnly + SameSite=Lax baru)
        Flask->>DB: Reset failed_logins, set last_login_at, catat activity_logs
        Flask-->>SPA: 200 { data: Me (user, permissions, preferences, identity) }
        SPA->>Flask: GET /api/auth/csrf (Ambil token CSRF milik sesi baru!)
        Flask-->>SPA: 200 { data: { csrf_token: "T_auth" } }
    end

    Note over SPA,DB: 3. Pemeriksaan Kata Sandi Sementara (must_change_password)
    alt me.must_change_password == true
        SPA->>SPA: Paksa redirect ke /profil (Mode Wajib Ganti Kata Sandi)
        User->>SPA: Kirim Kata Sandi Saat Ini & Kata Sandi Baru (>=10 kar, huruf+angka)
        SPA->>Flask: PUT /api/auth/password (X-CSRFToken: "T_auth")
        Flask->>DB: Update scrypt hash, session_version += 1, must_change_password = false
        Flask->>Flask: session.clear() -> login_user(user) (Sesi perangkat lain otomatis gugur!)
        Flask-->>SPA: 200 { data: { message: "Kata sandi diperbarui." } }
        SPA->>Flask: GET /api/auth/csrf (Segarkan token CSRF pasca rotasi sesi)
        SPA->>SPA: Buka akses penuh ke Dashboard (/)
    end

    Note over User,DB: 4. Logout Bersih
    User->>SPA: Klik Keluar
    SPA->>Flask: POST /api/auth/logout (X-CSRFToken)
    Flask->>DB: Catat activity_logs logout
    Flask->>Flask: logout_user() + session.clear()
    Flask-->>SPA: 200
    SPA->>SPA: queryClient.clear() + reset csrfToken -> Redirect /login
```

---

## 2. Diagram 7: Role-Based Access Control (RBAC) & Row-Level Scoping Flow

```mermaid
flowchart TB
    Req["Aksi Pengguna di Browser\n(Buka Halaman / Klik Tombol / Panggil API)"]

    subgraph L1["Lapisan 1: Frontend UX Guard (React — Kenyamanan UI, Bukan Batas Keamanan)"]
        NavFilter["Sidebar & Action Visibility\nSembunyikan menu/tombol bila !permissions.includes(perm)"]
        RouteGuard["React Router PermissionGuard\nCek must_change_password & permission halaman"]
        Req --> NavFilter --> RouteGuard
    end

    subgraph L2["Lapisan 2: Endpoint Gatekeeper (Flask utils/api.py @endpoint)"]
        ChkAuth{"current_user\nis_authenticated?"}
        ChkTemp{"permission != None &\nmust_change_password?"}
        ChkPerm{"can(current_user,\npermission)?"}
        ChkSchema{"Validasi Schema\nBody & Query?"}

        RouteGuard -- "HTTP Request + Cookie + X-CSRFToken" --> ChkAuth
        ChkAuth -- "Tidak" --> E401["HTTP 401 Unauthorized"]
        ChkAuth -- "Ya" --> ChkTemp
        ChkTemp -- "Ya" --> E403A["HTTP 403 Wajib Ganti Sandi"]
        ChkTemp -- "Tidak" --> ChkPerm
        ChkPerm -- "Tidak" --> E403B["HTTP 403 Forbidden"]
        ChkPerm -- "Ya" --> ChkSchema
        ChkSchema -- "Gagal" --> E422["HTTP 422 Validation Error"]
    end

    subgraph L3["Lapisan 3: Row-Level Data Isolation (Flask repositories/scope.py)"]
        RoleSwitch{"Peran Pengguna\n(current_user.role)"}
        S_Admin["admin\nAkses Seluruh Baris Data"]
        S_Dosen["dosen\nFilter Class.lecturer_id == own\nHanya Kelas, Peserta, Tugas, Nilai, Alert & Foto Kelasnya"]
        S_Mhs["mahasiswa\nFilter Student.user_id == own\nHanya Data Diri, Tugas Non-Draf, Nilai, Presensi & Foto Dosennya"]
        ScopeGet{"Baris Ditemukan\ndalam Cakupan?"}
        E404["HTTP 404 Not Found\n(Mencegah Enumerasi ID Lintas Pengguna)"]
        Success["Eksekusi Service + Audit Log + Commit\nHTTP 200 / 201 / 202"]

        ChkSchema -- "Valid" --> RoleSwitch
        RoleSwitch -- "admin" --> S_Admin --> ScopeGet
        RoleSwitch -- "dosen" --> S_Dosen --> ScopeGet
        RoleSwitch -- "mahasiswa" --> S_Mhs --> ScopeGet
        ScopeGet -- "Tidak" --> E404
        ScopeGet -- "Ya" --> Success
    end
```

---

## 3. Kebijakan Keamanan Menyeluruh pada Arsitektur Baru

### A. Penyimpanan Kredensial & Sesi (Zero Sensitive `localStorage`)
- **Dilarang keras** menyimpan password, token sesi, data profil pribadi, atau daftar hak akses di `localStorage` atau `sessionStorage`.
- Sesi autentikasi **100% menggunakan cookie sesi Flask** (`SESSION_COOKIE_HTTPONLY = True`, `SESSION_COOKIE_SAMESITE = "Lax"`, `SESSION_COOKIE_SECURE = True` pada produksi HTTPS, masa aktif 8 jam).
- Token CSRF hanya disimpan **di memori JavaScript (`csrfStore` Zustand)** selama tab hidup, tidak pernah ditulis ke `localStorage`.
- Satu-satunya data yang boleh disimpan di `localStorage` adalah preferensi non-sensitif UI:
  1. `saas-tema` (`"sistem" | "terang" | "gelap"`) untuk mencegah kilatan putih (*FOUC*) sebelum bundle dimuat di halaman login.
  2. `saas-terakhir-<username>` (integer ID notifikasi terakhir) untuk koordinasi antar-tab agar bunyi alarm tidak berbunyi dua kali.

### B. Proteksi CSRF End-to-End
- `Flask-WTF` `CSRFProtect` tetap aktif di seluruh method `POST`, `PUT`, `DELETE`, `PATCH`.
- Klien Axios selalu mengirim header `X-CSRFToken`.
- Karena komunikasi berjalan *same-origin* melalui Vite Proxy (dev) dan Nginx Reverse Proxy (prod), situs eksternal (`evil.example`) tidak dapat membaca respons `GET /api/auth/csrf` akibat kebijakan *Same-Origin Policy* browser maupun menyisipkan header kustom `X-CSRFToken` lintas origin.

### C. Pencegahan XSS & Content-Security-Policy (CSP)
1. **React Auto-Escaping:** Seluruh data pengguna (nama mahasiswa, topik pertemuan, jawaban tugas, feedback dosen, log aktivitas) dirender sebagai ekspresi JSX biasa (`{row.name}`), **tidak pernah** menggunakan `dangerouslySetInnerHTML`.
2. **Validasi Skema URL pada Tautan Pengumpulan Tugas:** Baik di backend (`services/assignments.py`: `urlsplit(link).scheme in ("http", "https")`) maupun di komponen React (`safeExternalUrl()`), skema berbahaya seperti `javascript:` atau `data:` ditolak, dan tautan eksternal selalu dirender dengan `target="_blank" rel="noopener noreferrer"`.
3. **Validasi Parameter Redirect Login (`?next=`):** Replikasi aturan `_safe_next()` (`pages.py`): target redirect wajib diawali `"/"`, tidak boleh diawali `"//"`, tidak boleh memuat `"\\"`, dan tidak memiliki `netloc` agar bebas dari serangan *Open Redirect*.
4. **Header Keamanan Produksi:**
   - `Content-Security-Policy`: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`
   - `X-Content-Type-Options: nosniff`
   - `X-Frame-Options: DENY`
   - `Referrer-Policy: same-origin`

### D. Keamanan Unggahan & Unduhan Berkas (Dipertahankan Penuh di Backend)
- **Foto Profil (`PUT /api/profile/photo`):** Maksimal 3 MB, maks 40 megapiksel (anti *decompression bomb*), minimal 96x96 piksel, dibuka & ditulis ulang sepenuhnya oleh Pillow sebagai JPEG RGB `512x512` (menghapus EXIF GPS & payload tersembunyi). Disajikan hanya melalui `GET /api/photos/<user_id>` yang memeriksa `scope.photo_owners(current_user)`.
- **Lampiran Tugas (`POST /api/assignments/<id>/submission`):** Maksimal 10 MB, daftar putih ekstensi (`pdf, docx, xlsx, pptx, zip, jpg, jpeg, png, txt, py, sql`), verifikasi *magic bytes* (`SIGNATURES`) + pemeriksaan arsip ZIP valid untuk format Office OpenXML, disimpan di luar web root dengan nama heksadesimal acak 32 karakter, dan diunduh selalu dengan `Content-Disposition: attachment`.
- **Berkas Tabular Import (`.xlsx`, `.csv`):** Maksimal 5 MB, proteksi *ZIP bomb* (`MAX_UNPACKED = 40 MB` di `services/tabular.py`), dan sanitasi *Excel Formula Injection* (`'=` pada `services/exporting.py`).
