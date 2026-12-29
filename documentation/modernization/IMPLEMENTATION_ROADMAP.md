# IMPLEMENTATION ROADMAP & MIGRATION STRATEGY — SAAS MODERNIZATION

**Fase:** FASE 2 — Perancangan Arsitektur Baru  
**Strategi Migrasi:** *Parallel Coexistence & Modular Incremental Migration* (Frontend lama tetap utuh dan berjalan di `:5000` selama pembangunan `frontend/` React hingga seluruh QA lulus 100%).

---

## 1. Strategi Migrasi Fitur Lama Tanpa Regresi

1. **Koeksistensi Aman:** Seluruh template Jinja2 dan berkas `application/static/` **tidak dihapus** selama proses pembangunan React. Hal ini memungkinkan verifikasi berdampingan (*side-by-side comparison*) antara perilaku asli dan perilaku React pada database yang sama.
2. **Paritas Route & Deep-Link 100%:** Seluruh path URL, query string (`?id=`, `?kelas=`, `?pertemuan=`, `?buka=`, `?buat=`, `?periksa=`, `?selesai=`), dan hash tab (`#peserta`, `#pertemuan`, `#tugas`, `#nilai`, `#kehadiran`, `#daftar`, `#rekap`, `#jadwal`, `#berkas`, `#riwayat`, `#masuk`, `#email`, `#preferensi`) dipertahankan identik agar notifikasi existing di database tetap valid.
3. **Urutan Prioritas Modul (Sesuai Bagian 11 Master Prompt):**
   1. Authentication & Session Guard (`/login`, logout, session check, forced password change)
   2. Role-Based Dashboards (`/` untuk Admin, Dosen, dan Mahasiswa)
   3. User Management (`/pengguna`) & Profile (`/profil`)
   4. Student Management (`/mahasiswa`, `/mahasiswa/:id`, Export & 2-Step Import)
   5. Lecturer Management (`/dosen`, `/dosen/:id`)
   6. Course Management (`/mata-kuliah`)
   7. Class, Semester & Enrollment Management (`/kelas`, `/kelas/:id#peserta`)
   8. Attendance & Meetings (`/presensi`, `/kelas/:id#pertemuan`, `/kelas/:id#kehadiran`)
   9. Assignment Management (`/tugas`, `/kelas/:id#tugas`)
   10. Assignment Submission & File Attachment (`/tugas/:id` sisi Mahasiswa)
   11. Grading, Dynamic Composition 100%, History & 2-Step Gradebook File Import (`/nilai`, `/kelas/:id#nilai`, `/tugas/:id` sisi Dosen)
   12. Alerts & Notification Center + Polling Alarm (`/alert`, `/notifikasi`, Topbar Bell)
   13. Reporting & Daily Worker PDFs (`/laporan`)
   14. Automation, Worker Schedule & Inbox Dropzone (`/otomatisasi`)
   15. Activity Logs & System Settings (`/log`, `/pengaturan`)

---

## 2. Peta Jalan Implementasi Bertahap (FASE 3 – FASE 10)

```mermaid
flowchart TD
    F3["FASE 3: Setup React, TypeScript, Vite, Tailwind & Core API Client"]
    F4["FASE 4: Design System Reusable Components & Responsive App Shell"]
    F5["FASE 5: Authentication, CSRF Rotation, Session & Protected Routes"]
    F6["FASE 6: Role-Based Dashboards (Admin, Dosen, Mahasiswa) & Recharts"]
    F7A["FASE 7A: Modul Master & Identitas\n(Pengguna, Profil/Foto, Mahasiswa, Dosen, Mata Kuliah, Kelas & Semester)"]
    F7B["FASE 7B: Modul Perkuliahan Inti\n(Pertemuan, Presensi/Daftar Hadir, Tugas, Pengumpulan, Nilai & Komposisi)"]
    F7C["FASE 7C: Modul Operasional & Sistem\n(Alert, Notifikasi & Email, Laporan, Otomatisasi Worker, Log, Pengaturan)"]
    F8["FASE 8: Integrasi 3D (Three.js + R3F + Drei) & Optimasi WebGL"]
    F9["FASE 9: Quality Assurance Menyeluruh (Vitest, Pytest, Playwright E2E, Perf & A11y)"]
    F10["FASE 10: Konfigurasi Deployment Production & Pembaruan 9 Dokumen Proyek"]

    F3 --> F4 --> F5
    F5 --> F6
    F5 --> F7A --> F7B --> F7C
    F6 --> F8
    F7C --> F9
    F8 --> F9 --> F10
```

---

## 3. Rincian Target, Dependency, Risiko & Verifikasi Setiap Fase

### FASE 3: Setup React, TypeScript, Tailwind & Core Infrastructure
- **Tujuan:** Membangun fondasi `frontend/` yang bersih, terketik kuat, dan terhubung ke Flask melalui Vite Proxy.
- **Pekerjaan Utama:**
  - Inisialisasi Vite + React + TypeScript (`strict: true`), Tailwind CSS, React Router, Axios, TanStack Query, Zustand, React Hook Form, Zod, Lucide React, Motion, Recharts, TanStack Table, Vitest.
  - Penambahan endpoint ringan *non-breaking* `GET /api/auth/csrf` pada `application/routes/identity.py`.
  - Pembuatan struktur folder modular `frontend/src/`, konfigurasi `.env.development` / `.env.example`, `apiClient.ts` (interceptor CSRF + `ApiError` + `downloadBlob`), `queryKeys.ts`, dan seluruh kontrak TypeScript `types/domain.ts` sesuai `serializers.py`.
- **Dependency:** Persetujuan dokumen arsitektur Fase 2; Node.js & npm tersedia di sistem.
- **Risiko & Mitigasi:** Ketidakcocokan versi mayor peer-dependency (khususnya React 19 vs R3F/Testing Library) -> kunci versi stabil yang kompatibel sejak `package.json` dibuat dan verifikasi `npm run typecheck` + `npm run build`.
- **Kriteria Selesai (DoD):** `vite build`, `tsc --noEmit`, dan `vitest run` untuk unit test `apiClient` & `errorHandler` lulus 100%; seluruh 148 `pytest` backend tetap utuh.

### FASE 4: Design System & App Shell
- **Tujuan:** Membangun sistem desain *Premium Modern SaaS Dashboard* yang seragam dengan Light/Dark mode dan aksesibilitas WCAG 2.2 AA.
- **Pekerjaan Utama:**
  - Token warna CSS Variables (Light & Dark), tipografi (`Plus Jakarta Sans` & `Inter` tabular-nums), spacing, radius, dan shadow.
  - Implementasi komponen UI reusable: `Button`, `Input`, `DecimalInput`, `Select`, `Textarea`, `Checkbox`, `Radio`, `Switch`, `SegmentedControl`, `Badge`, `Avatar`, `Dropdown`, `Modal`, `Drawer`, `Tooltip`, `Tabs`, `Card`, `StatCard`, `DataTable` (desktop table + mobile card view + pagination + filter + search), `DropZone`, `PresenceMeter`, `Toast`, `Skeleton`, `EmptyState`, `ErrorState`, `ConfirmDialog`, `SecretDialog`.
  - Implementasi `AppLayout`: Sidebar (expanded, collapsed, mobile drawer, role-based menu), Topbar, Breadcrumb, `PageHeader`, Theme Toggle.
- **Dependency:** Fase 3 selesai.
- **Risiko & Mitigasi:** Kontras warna badge/teks di dark mode kurang dari 4.5:1 atau tabel melebar di layar 360px -> uji komponen di Vitest + pemeriksaan responsif 360px–1920px.
- **Kriteria Selesai (DoD):** Seluruh komponen primitif terbangun dengan state lengkap (`default/hover/focus/disabled/loading/error`), bebas error TypeScript, dan teruji di Vitest.

### FASE 5: Authentication, Session Validation & Role Navigation
- **Tujuan:** Menghubungkan siklus autentikasi penuh antara React dan Flask.
- **Pekerjaan Utama:**
  - Halaman `/login` modern (username, password, toggle visibility, error/lockout feedback, shake pada gagal, redirect `?next=` aman, theme toggle, slot visual latar).
  - Hook autentikasi (`useCurrentUserQuery`, `useLoginMutation`, `useLogoutMutation`), `ProtectedRoute`, `MustChangePasswordGuard` (redirect otomatis ke `/profil` saat sandi sementara aktif), `PermissionGuard` (33 permission), serta sinkronisasi preferensi `theme` & `motion` dari `/api/auth/me`.
- **Dependency:** Fase 3 & Fase 4 selesai.
- **Risiko & Mitigasi:** Token CSRF basi sesaat setelah `login` atau `change_password` -> segarkan token CSRF otomatis di `onSuccess` mutasi login/logout/password.
- **Kriteria Selesai (DoD):** Login, reload sesi, proteksi route per role, paksa ganti sandi sementara, dan logout berjalan mulus terhadap backend Flask.

### FASE 6: Dashboard Berdasarkan Role (Admin, Dosen, Mahasiswa)
- **Tujuan:** Menghadirkan tiga pengalaman dashboard yang fokus pada kebutuhan masing-masing peran menggunakan 100% data aktual `GET /api/dashboard`.
- **Pekerjaan Utama:**
  - **Administrator Dashboard:** Hero kehadiran + slot visualisasi kelas (mode 2D `FlatBars2D` siap pakai, siap di-upgrade ke 3D R3F di Fase 8), 7 `StatCard` interaktif, grafik perbandingan nilai kelas, grafik distribusi nilai huruf, grafik tren kehadiran (Recharts), kartu alert terbuka, panel status heartbeat worker & jadwal job, serta feed aktivitas terbaru.
  - **Dosen Dashboard:** Hero pertemuan berikutnya + metrik kehadiran & nilai, 6 tombol *Akses Cepat*, 5 `StatCard`, panel *Perlu Anda tangani* (tugas menunggu dinilai & presensi belum diisi), grafik kehadiran & nilai per kelas, tren kehadiran, agenda jadwal mengajar, dan alert kelas.
  - **Mahasiswa Dashboard:** Hero sapaan + pengingat risiko + pertemuan berikutnya + 2 cincin progres (`Rata-rata kehadiran` & `Tugas dikumpulkan`), 5 `StatCard`, daftar *Mata kuliah saya* (meter kehadiran berbatas `threshold%` + nilai akhir / progres bobot dinilai), daftar *Tugas terdekat* dengan badge sisa waktu, peringatan akademik, dan jadwal kuliah.
- **Dependency:** Fase 5 selesai.
- **Kriteria Selesai (DoD):** Ketiga dashboard merender data nyata `/api/dashboard` dengan loading skeleton, empty state, dan error retry yang lengkap tanpa satu pun angka fiktif.

### FASE 7: Migrasi Seluruh Modul Akademik & Operasional
- **Tujuan:** Memigrasikan ke-12+ modul fitur beserta seluruh sub-tab, modal CRUD, import/export, pencarian global, dan polling alarm notifikasi.
- **Pekerjaan Utama (3 Gelombang Modular Teruji):**
  - **7A (Identitas & Master):** Profil + Canvas Photo Cropper 512x512 + Preferensi Suara/Notifikasi (`/profil`), Pengguna (`/pengguna`), Mahasiswa + Import Excel 2 Langkah + Export (`/mahasiswa`, `/mahasiswa/:id`), Dosen (`/dosen`, `/dosen/:id`), Mata Kuliah (`/mata-kuliah`), Kelas + Semester + Pendaftaran Peserta (`/kelas`, `/kelas/:id#peserta`).
  - **7B (Perkuliahan, Tugas & Penilaian):** Pertemuan (`/kelas/:id#pertemuan`), Presensi Daftar Hadir + Rekap + Export + Dirty Blocker (`/presensi`, `/kelas/:id#kehadiran`), Tugas (`/tugas`, `/kelas/:id#tugas`), Pengumpulan Mahasiswa + Konfeti + Lampiran & Penilaian Dosen (`/tugas/:id`), Nilai + Editor Komposisi 100% + Riwayat Nilai + Import Berkas Nilai/Presensi 2 Langkah (`/nilai`, `/kelas/:id#nilai`).
  - **7C (Komunikasi, Laporan, Otomatisasi & Sistem):** Global Search Popover (`Ctrl+K`), Topbar Notification Poller + WebAudio Alarm, Alert (`/alert`), Notifikasi & Pengiriman Email (`/notifikasi`), Laporan & Laporan Harian (`/laporan`), Otomatisasi Worker & Folder Masuk (`/otomatisasi`), Log Aktivitas (`/log`), Pengaturan & Kategori Nilai Huruf (`/pengaturan`).
- **Dependency:** Fase 4 & Fase 5 selesai.
- **Kriteria Selesai (DoD):** Setiap modul lulus pengujian komponen & integrasi API sebelum lanjut ke gelombang berikutnya; seluruh 99 endpoint existing terhubung tanpa tombol mati.

### FASE 8: Integrasi Three.js (React Three Fiber & Drei)
- **Tujuan:** Mengintegrasikan pengalaman 3D ikonik SAAS yang hemat daya, interaktif, faktual, dan aman dari kebocoran memori WebGL.
- **Pekerjaan Utama:**
  - `components/three/` lengkap (`LoginCampusScene`, `AdminAttendanceScene`, `ThreeCanvasShell`, `WebGLErrorBoundary`, `GlassAttendanceBar`, `ThresholdPlane`, `GentleCameraRig`, aset/model GLB ringan teroptimasi).
  - Lazy loading (`React.lazy` + `Suspense`), deteksi `IntersectionObserver` + `document.hidden`, sinkronisasi `motion` (`aktif/minimal/nonaktif`) & `prefers-reduced-motion`, dukungan tampilan paginasi/filter untuk `> 12` kelas aktif, disposal resource menyeluruh saat unmount, dan fallback otomatis ke 2D saat WebGL mati.
- **Dependency:** Fase 5 & Fase 6 selesai.
- **Kriteria Selesai (DoD):** Scene 3D Login dan Dashboard tampil mulus >= 30–60 FPS di perangkat menengah, `0` draw call saat dijeda/di luar layar, dan fallback 2D bekerja 100% saat WebGL dinonaktifkan.

### FASE 9: Testing & Quality Assurance Menyeluruh
- **Tujuan:** Memverifikasi kualitas fungsional, keamanan, aksesibilitas, responsivitas, dan performa di seluruh aplikasi.
- **Pekerjaan Utama:**
  - Menyiapkan/memverifikasi environment Python `.venv` + MySQL test DB (`saas_test`) dan menjalankan seluruh **148+ pengujian `pytest`** backend.
  - Menjalankan unit & component tests **Vitest + React Testing Library** untuk komponen UI, form Zod, API client, RBAC guard, dan dashboard.
  - Menjalankan pengujian **Playwright E2E** mencakup 10 skenario wajib lintas role (Admin, Dosen, Mahasiswa, pembatasan akses antar-role, siklus otomatisasi worker, responsivitas mobile/tablet/desktop, dark/light mode, dan fallback WebGL).
  - Audit ukuran bundle produksi, frame rate 3D, dan aksesibilitas.

### FASE 10: Konfigurasi Deployment & Dokumentasi Lengkap
- **Tujuan:** Menyiapkan paket siap jalan untuk development maupun production beserta pembaruan seluruh dokumentasi proyek.
- **Pekerjaan Utama:**
  - Konfigurasi skrip jalankan development & build production, contoh konfigurasi reverse proxy Nginx + HTTPS + Waitress + Worker, serta pemastian tidak ada secret di repositori.
  - Penyusunan/pembaruan 9 dokumen standar: `README.md`, `INSTALLATION.md`, `DEVELOPMENT_GUIDE.md`, `DEPLOYMENT_GUIDE.md`, `API_DOCUMENTATION.md`, `FRONTEND_GUIDE.md`, `THREE_JS_GUIDE.md`, `TESTING_GUIDE.md`, dan `CHANGELOG.md`, ditutup dengan Laporan QA Final.
