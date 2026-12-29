# SYSTEM ARCHITECTURE — SMART ACADEMIC AUTOMATION SYSTEM (SAAS) MODERNIZATION

**Fase:** FASE 2 — Perancangan Arsitektur Baru  
**Tanggal Rancangan:** 27 Desember 2026  
**Pendekatan Utama:** *Decoupled Frontend–Backend Separation* dengan *Single-Origin Reverse Proxy*  
**Acuan Audit:** [PROJECT_AUDIT.md](./PROJECT_AUDIT.md), [API_INVENTORY.md](./API_INVENTORY.md), [DATABASE_ANALYSIS.md](./DATABASE_ANALYSIS.md)

---

## 1. Ringkasan Eksekutif Arsitektur Target

Modernisasi SAAS memisahkan lapisan presentasi menjadi **Single-Page Application (SPA) berbasis React + TypeScript + Vite** di dalam folder `frontend/`, sementara **seluruh backend Flask (`application/`), proses worker otomatisasi (`automation/`), dan database MySQL 26 tabel (`database/`) tetap dipertahankan penuh** sebagai sumber tunggal logika bisnis, otorisasi data, penyimpanan berkas, pelaporan PDF/Excel, serta penjadwalan job latar belakang.

Prinsip arsitektur yang dikunci berdasarkan hasil audit kode sumber:
1. **Zero Business Logic Duplication / Rewrite:** Perhitungan nilai akhir, validasi bobot komponen 100%, perhitungan kehadiran tanpa pembulatan dini, deduplikasi alert `open_key`, dan pembuatan laporan PDF/Excel tetap 100% dieksekusi oleh backend Flask.
2. **Same-Origin Cookie & CSRF Integrity:** Baik di mode *development* (melalui **Vite Dev Proxy**) maupun *production* (melalui **Nginx Reverse Proxy**), browser berkomunikasi melalui **satu origin tunggal**. Dengan demikian cookie sesi `HttpOnly` + `SameSite=Lax` milik Flask-Login bekerja alami tanpa perlu melonggarkan kebijakan CORS atau menyimpan kredensial di `localStorage`.
3. **100% Deep-Link Compatibility:** Seluruh route URL berbahasa Indonesia (`/mahasiswa`, `/dosen`, `/kelas/:id#nilai`, `/tugas/:id`, `/alert?id=:id`, `/otomatisasi#berkas`, `/laporan`, dll.) dipertahankan identik di React Router agar tautan pada kolom `notifications.link` di MySQL dan email SMTP tetap berfungsi tanpa perubahan.
4. **Selective, Performance-First 3D Layer:** Komponen 3D berbasis **Three.js + React Three Fiber (R3F) + Drei** hanya dimuat secara *lazy chunk* pada halaman Login dan Dashboard yang membutuhkannya, memiliki *WebGL Error Boundary* ke visualisasi 2D faktual, serta menghormati preferensi `user_preferences.motion` dan `prefers-reduced-motion`.

---

## 2. Diagram 1: System Architecture (Development & Production)

```mermaid
flowchart TB
    subgraph Client["Client Layer - Browser"]
        UI["React 19 + TypeScript SPA\nTailwind CSS + Design System"]
        State["TanStack Query + Zustand\nAxios Centralized Client"]
        Viz["Visualisasi Data & 3D\nRecharts 2D + React Three Fiber 3D"]
        Audio["Browser Capabilities\nWebAudio Alarm + Notification API + Canvas Cropper"]
        UI --> State
        UI --> Viz
        UI --> Audio
    end

    subgraph Edge["Single-Origin Gateway Layer"]
        Proxy["Development: Vite Proxy :5173\nProduction: Nginx Reverse Proxy :443 HTTPS"]
        StaticBuild["Production Static Assets\nfrontend/dist - JS, CSS, Fonts, GLB, WebP"]
    end

    subgraph Backend["Application Backend - Python Flask"]
        WSGI["Waitress WSGI Server :5000\nrun.py - 8 Threads"]
        Blueprints["Flask Blueprints & @endpoint\n99 REST API Routes + /healthz"]
        Security["Security Middleware\nFlask-Login Session + Flask-WTF CSRF + RBAC"]
        Services["17 Domain Services\nAcademic, Grading, Attendance, Alerts, Reports"]
        Scope["Repositories Layer\nscope.py Row-Level Filter + summary.py"]
        WSGI --> Security --> Blueprints --> Services --> Scope
    end

    subgraph WorkerProc["Automation Process - Terpisah"]
        Worker["automation.worker\nSingleInstance MySQL GET_LOCK"]
        Scheduler["APScheduler BlockingScheduler\nScheduleSync tiap 10 detik + Queue Drain tiap 5 detik"]
        Jobs["8 Background Jobs\nAttendance, Alerts, File Import, Reminders, Email, Daily PDF, Health, Backup"]
        Worker --> Scheduler --> Jobs
    end

    subgraph Storage["Persistence & External Services"]
        MySQL[("MySQL 8.0 / MariaDB 10.11\n26 Tabel InnoDB utf8mb4")]
        DataDir[("Protected File Storage - data/\nfoto, pengumpulan, masuk, selesai, gagal, laporan")]
        ReportDir[("Daily Reports & Backups\nreports/daily/ & backups/*.zip")]
        SMTP["SMTP Server\nSTARTTLS Email Delivery"]
    end

    State -- "HTTPS / HTTP Same-Origin\nJSON & Multipart + Cookie + X-CSRFToken" --> Proxy
    Proxy -- "Static Assets /*" --> StaticBuild
    Proxy -- "/api/* & /healthz" --> WSGI

    Scope --> MySQL
    Services --> DataDir
    Services --> ReportDir

    Jobs --> MySQL
    Jobs --> DataDir
    Jobs --> ReportDir
    Jobs --> SMTP
```

---

## 3. Diagram 4: Database Architecture & Domain Partitioning

Ke-26 tabel existing dikelompokkan ke dalam 6 domain fungsional dengan batas integritas referensial yang tegas (`RESTRICT` untuk melindungi riwayat akademik, `CASCADE` untuk entitas anak langsung, dan `SET NULL` untuk jejak audit aktor):

```mermaid
flowchart LR
    subgraph D1["1. Identity & People"]
        T_Users["users"]
        T_Prefs["user_preferences"]
        T_Students["students"]
        T_Lecturers["lecturers"]
        T_Users --> T_Prefs
        T_Users -. "SET NULL" .-> T_Students
        T_Users -. "SET NULL" .-> T_Lecturers
    end

    subgraph D2["2. Curriculum & Classes"]
        T_Semesters["semesters"]
        T_Courses["courses"]
        T_Classes["classes"]
        T_Enroll["enrollments"]
        T_Semesters -- "RESTRICT" --> T_Classes
        T_Courses -- "RESTRICT" --> T_Classes
        T_Lecturers -- "RESTRICT" --> T_Classes
        T_Classes -- "RESTRICT" --> T_Enroll
        T_Students -- "RESTRICT" --> T_Enroll
    end

    subgraph D3["3. Attendance"]
        T_Meetings["meetings"]
        T_Attend["attendance"]
        T_Classes -- "RESTRICT" --> T_Meetings
        T_Meetings -- "RESTRICT" --> T_Attend
        T_Enroll -- "RESTRICT" --> T_Attend
    end

    subgraph D4["4. Grading & Coursework"]
        T_Comp["grade_components"]
        T_CScore["component_scores"]
        T_Assign["assignments"]
        T_Sub["submissions"]
        T_Grades["grades"]
        T_GHist["grade_history"]
        T_GScale["grade_scales"]
        T_Classes -- "CASCADE" --> T_Comp
        T_Comp -- "RESTRICT" --> T_CScore
        T_Meetings -- "RESTRICT" --> T_Assign
        T_Comp -- "RESTRICT" --> T_Assign
        T_Assign -- "RESTRICT" --> T_Sub
        T_Enroll -- "RESTRICT" --> T_CScore
        T_Enroll -- "RESTRICT" --> T_Sub
        T_Enroll -- "RESTRICT" --> T_Grades
        T_Enroll -- "RESTRICT" --> T_GHist
    end

    subgraph D5["5. Alerting & Messaging"]
        T_Alerts["alerts\n(open_key UNIQUE)"]
        T_Notif["notifications\n(in_app & email queue)"]
        T_NLog["notification_logs"]
        T_Students -- "CASCADE" --> T_Alerts
        T_Classes -- "CASCADE" --> T_Alerts
        T_Alerts -- "CASCADE" --> T_Notif
        T_Users -- "CASCADE" --> T_Notif
        T_Notif -- "CASCADE" --> T_NLog
    end

    subgraph D6["6. Automation & Audit"]
        T_AJob["automation_jobs"]
        T_ALog["automation_logs\n(run_key UNIQUE)"]
        T_Beat["worker_heartbeats"]
        T_Import["imports"]
        T_ActLog["activity_logs"]
        T_Setting["system_settings"]
        T_AJob -- "CASCADE" --> T_ALog
    end
```

---

## 4. Matriks Keputusan Teknologi Final

| Lapisan | Teknologi Standar | Peran Spesifik di SAAS | Alasan Teknis |
|---|---|---|---|
| **UI Framework & Bahasa** | React 19 + TypeScript 5 (Strict) | Komponen UI deklaratif & kontrak tipe 1:1 dengan `serializers.py` | Menghilangkan bug manipulasi DOM imperatif `el()` dan mencegah *undefined property access* pada payload multi-peran. |
| **Build Tool** | Vite 6 | Dev server dengan HMR cepat, proxy `/api`, dan *code-splitting* produksi | Mendukung pemisahan chunk `three`, `recharts`, dan halaman per fitur sehingga *initial load* sangat ringan. |
| **Styling** | Tailwind CSS + CSS Custom Properties | Token warna Light/Dark, layout responsif, komponen konsisten WCAG 2.2 AA | Menggantikan ketergantungan penuh pada CSS `light-dark()` browser baru dengan sistem token yang kompatibel luas. |
| **Routing** | React Router v7 (Library Mode) | Navigasi SPA, `ProtectedRoute`, RBAC guard, `useBlocker` untuk form nilai/presensi kotor | Mendukung preservasi 100% URL Bahasa Indonesia, query string, dan hash tab existing. |
| **HTTP & Server State** | Axios + TanStack Query v5 | API client terpusat, CSRF interceptor, caching, background refetch, dan paginasi | Menggantikan fetch manual dan state loading/error berulang di 20 halaman. |
| **Client State** | Zustand | State ringan untuk sesi user aktif, token CSRF in-memory, tema/motion/suara, status sidebar | Bebas boilerplate, mudah diakses baik dari komponen React maupun interceptor Axios dan loop R3F. |
| **Forms & Validasi** | React Hook Form + Zod | Validasi input client-side termasuk normalisasi koma desimal (`80,5`) & pemetaan `error.fields` server | Menyamakan aturan validasi UI dengan `application/utils/validation.py` di Flask. |
| **Tabel & Grafik 2D** | TanStack Table v8 + Recharts | Tabel server-paginated & client-filtered (`grades`, `attendance`), serta grafik perbandingan/tren | Mendukung mode tabel desktop dan transformasi kartu responsif di ponsel secara aksesibel. |
| **Ikon & Animasi UI** | Lucide React + Motion (`motion/react`) | Ikonografi konsisten dan transisi halus yang patuh pada `motion: aktif \| minimal \| nonaktif` | Menggantikan sprite `_icons.html` dengan tree-shakeable SVG icons dan kontrol reduced-motion terpusat. |
| **Engine 3D** | Three.js + React Three Fiber + Drei | Visualisasi 3D Login Digital Campus & 3D Glass Analytics Dashboard Admin | Siklus hidup WebGL terkelola otomatis (mount/unmount disposal), deklaratif, dan terhubung langsung ke data API. |
| **Backend & Worker** | Python 3.12/3.13, Flask 3.1, SQLAlchemy 2.0, MySQL 8, Alembic, APScheduler, Waitress | Seluruh REST API, RBAC, database, laporan PDF/XLSX, email SMTP, dan 8 background jobs | **Dipertahankan penuh** tanpa menulis ulang logika bisnis yang sudah lulus 148 pengujian `pytest`. |
| **Testing** | Vitest + React Testing Library + Playwright + Pytest | Unit/komponen frontend, regresi backend, dan pengujian E2E lintas peran | Menjamin kualitas end-to-end tanpa regresi fitur lama. |

---

## 5. Topologi Lingkungan Eksekusi

### A. Mode Development (Selama Pengembangan & Migrasi)
1. **MySQL Server (`127.0.0.1:3306`):** Menjalankan `saas_db` (data pengembangan/contoh) dan `saas_test` (khusus `pytest`).
2. **Flask Backend (`127.0.0.1:5000`):** Dijalankan melalui `.venv\Scripts\python run.py --debug`. Seluruh template lama di `http://127.0.0.1:5000` tetap berjalan sebagai pembanding visual/fungsional (*parallel coexistence*).
3. **Automation Worker:** Dijalankan terpisah melalui `.venv\Scripts\python -m automation.worker`.
4. **Vite Dev Server (`127.0.0.1:5173`):** Melayani aplikasi React dengan HMR dan mem-proxy seluruh request `/api/*` serta `/healthz` ke `http://127.0.0.1:5000` (`changeOrigin: false` / mempertahankan cookie sesi lokal pada satu origin browser `http://127.0.0.1:5173`).

### B. Mode Production
1. **Frontend Static Build:** `npm run build` di `frontend/` menghasilkan aset statis terkompresi dan *content-hashed* di `frontend/dist/`.
2. **Reverse Proxy (Nginx / Caddy / IIS ARR):** Menerima trafik HTTPS (`:443`), menyajikan berkas statis `frontend/dist/` dengan fallback SPA `try_files $uri /index.html`, serta meneruskan `/api/*` dan `/healthz` ke Waitress (`127.0.0.1:5000`) dengan header `X-Forwarded-For` dan `X-Forwarded-Proto`.
3. **WSGI Server & Worker:** Waitress (`python run.py`, 8 threads) dan `python -m automation.worker` berjalan sebagai layanan latar belakang / Task Scheduler terpisah dengan `SESSION_COOKIE_SECURE=true`.
