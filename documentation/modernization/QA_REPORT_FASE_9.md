# Laporan Quality Assurance Menyeluruh — FASE 9 (SAAS Modernisasi React + TypeScript + R3F)

## 1. Ringkasan Eksekutif

Seluruh modul **Smart Academic Automation System (SAAS)** versi React + TypeScript + Vite + Tailwind CSS + React Three Fiber (R3F) + Drei telah melalui proses **Quality Assurance (QA)** berlapis terhadap backend asli **Python / Flask + SQLAlchemy + MariaDB/MySQL (26 tabel) + APScheduler Worker**:

| Lapisan Pengujian | Alat Uji | Cakupan | Hasil Akhir |
| --- | --- | --- | --- |
| **Static Type Analysis** | TypeScript `tsc -b --noEmit` | Seluruh modul `src/` (strict mode) | **LULUS (0 error)** |
| **Frontend Unit & Integration** | Vitest 3 + React Testing Library | 9 berkas uji (`34` test cases) | **34 / 34 LULUS (100%)** |
| **Production Build & Code Splitting** | Vite 6 + Rollup | `3.437` modul, pemisahan chunk `vendor-three` & `vendor-r3f` | **LULUS (0 warning)** |
| **Backend Unit & Integration** | Pytest + MariaDB (`saas_db_test`) | 7 berkas uji (`148` test cases) | **148 / 148 LULUS (100%)** |
| **End-to-End (E2E) Full-Stack Live** | Playwright + Microsoft Edge Chromium | 4 suite terintegrasi (10 skenario multi-role + audit 21 rute + Three.js WebGL & fallback 2D + Worker CSV/PDF) | **4 / 4 Suite LULUS (100%)** |

---

## 2. Matriks Pemeriksaan 14 Aspek QA (Sesuai Spesifikasi Fase 9)

1. **Seluruh Halaman (21 Halaman):** Seluruh halaman daftar, detail, pengaturan, laporan, log, otomatisasi, profil, login, 403, dan 404 telah dirender dan diuji langsung terhadap API Flask tanpa satu pun `pageerror` atau exception runtime.
2. **Seluruh Route & Deep-Link Bahasa Indonesia:** Seluruh 21 route (`/login`, `/`, `/pengguna`, `/mahasiswa`, `/mahasiswa/:id`, `/dosen`, `/dosen/:id`, `/mata-kuliah`, `/kelas`, `/kelas/:id`, `/presensi`, `/tugas`, `/tugas/:id`, `/nilai`, `/alert`, `/notifikasi`, `/laporan`, `/otomatisasi`, `/log`, `/pengaturan`, `/profil`, `*`), query string (`?next=`, `?id=`, `?kelas=`, `?pertemuan=`, `?buka=`, `?buat=`, `?periksa=`, `?selesai=`), dan hash tab (`#peserta`, `#pertemuan`, `#tugas`, `#nilai`, `#kehadiran`, `#daftar`, `#rekap`, `#jadwal`, `#berkas`, `#riwayat`, `#masuk`, `#email`, `#preferensi`) dipertahankan 1:1 sesuai tautan notifikasi di database MySQL.
3. **Integrasi API:** Seluruh endpoint REST `/api/*` dan `/healthz` terhubung melalui `apiClient` terpusat dengan pembongkaran envelope `{ data, meta }`, pemetaan error HTTP `400/401/403/404/409/422/429/500`, serta unduhan biner blob (`%PDF` / `.xlsx` / `.csv`) terverifikasi magic bytes.
4. **Authentication:** Login multi-peran (`admin.demo`, `0510018801`, `24010001`), toggle visibilitas sandi, penolakan sandi salah (`401`), pengalihan `?next=` anti-Open-Redirect (`safeNextPath`), pemaksaan ganti kata sandi sementara (`must_change_password`), dan logout dengan rotasi sesi terverifikasi penuh.
5. **Authorization & 6. RBAC:** Penyaringan menu Sidebar berbasis izin (`permissions`), perlindungan halaman `<ProtectedRoute>` yang menampilkan halaman `Akses ditolak (403)` saat mahasiswa mengakses `/pengaturan` atau dosen mengakses `/otomatisasi`, serta verifikasi langsung di lapisan backend Flask (`GET /api/settings` oleh mahasiswa mengembalikan HTTP `403`).
7. **CRUD Nyata (Tanpa Dummy Data):** Tambah/ubah/hapus mahasiswa, pembuatan akun login satu kali tampil (`SecretDialog`), pembuatan tugas dosen, pengumpulan jawaban + berkas PDF mahasiswa, penilaian desimal koma Indonesia (`88,5`) + penguncian pengumpulan setelah dinilai, eksekusi job manual worker, serta unggah berkas CSV ke folder masuk worker (`2 dari 3` baris diproses) terverifikasi end-to-end di database MariaDB.
8. **Form Validation:** Validasi klien berbasis React Hook Form + Zod (pesan Bahasa Indonesia seperti `"Isi nama pengguna."`, `"Isi kata sandi."`, batas desimal `0..100`) dan pemetaan error field HTTP `422` dari backend (`applyServerErrorsToForm`) berjalan konsisten.
9. **Responsive Layout:** Diuji otomatis dengan pengukuran `documentElement.scrollWidth - clientWidth <= 1` pada viewport Smartphone (`390×844` + navigasi Drawer mobile), Tablet (`768×1024`), Laptop (`1366×768`), dan Desktop (`1440×900`) serta seluruh rute utama tanpa horizontal overflow.
10. **Light dan Dark Mode:** Token warna CSS semantik (`--bg-canvas`, `--bg-surface`, `--text-primary`, `--brand`) mendukung pertukaran instan Light/Dark mode pada Topbar dan halaman Login disertai sinkronisasi preferensi ke `PUT /api/preferences`.
11. **Three.js, React Three Fiber & Drei:**
    - `LoginCampusScene` (shader depth-map kampus siang/malam + simpul geometris + model `saas-emblem.glb`) dan `AdminAttendanceScene` (balok kaca kehadiran proporsional data nyata + bidang batas kehadiran + suar status worker/alert 3D + model `saas-emblem.glb`) dimuat secara lazy (`React.lazy` + `Suspense`).
    - Pertukaran mode `2D <-> Tampilan 3D` serta fallback otomatis ke `FlatAttendanceBars2D` ketika WebGL tidak tersedia (`WebGLRenderingContext = undefined`) berjalan mulus tanpa error.
12. **Performance:**
    - `domInteractive` halaman awal tercatat `< 5.000 ms` pada pengujian otomatis (rata-rata ratusan milidetik pada bundle produksi).
    - Pemisahan chunk produksi menjaga entry bundle `index` tetap ramping (`107,12 kB` / `30,90 kB` gzip) dan CSS `48,35 kB` (`9,31 kB` gzip), sedangkan engine 3D (`vendor-three` `178,24 kB` gzip & `vendor-r3f` `69,40 kB` gzip) hanya diunduh secara dinamis saat dibutuhkan.
    - Deteksi otomatis software WebGL rasterizer (`isSoftwareWebGLRenderer()`) menyesuaikan DPR, frame pacing `demand`, dan melewati konvolusi cubemap PMREM berat pada perangkat tanpa akselerasi GPU perangkat keras.
13. **Accessibility (WCAG 2.2 AA):** Tautan lewati navigasi (`"Langsung ke isi utama"`), struktur landmark semantik (`aside`, `nav`, `header`, `main`), hierarki heading `<h1>` di setiap halaman, `role="dialog"` + `aria-modal="true"` + penutupan `Escape`, `aria-label` deskriptif penuh angka nyata pada setiap kanvas 3D dan grafik Recharts, serta penghormatan `prefers-reduced-motion` / `data-motion="nonaktif"`.
14. **Security:**
    - Cookie sesi Flask tetap `HttpOnly` dan `SameSite=Lax` (`document.cookie` terbukti tidak memuat `session=`).
    - Tidak ada kata sandi atau token sesi sensitif di `localStorage`.
    - Permintaan mutasi tanpa header `X-CSRFToken` terbukti ditolak backend dengan HTTP `400` (`csrf_failed`), dan `apiClient` otomatis menyegarkan token CSRF saat rotasi sesi.
    - Input berbahaya seperti `<b>Mahasiswa Uji E2E</b>` di-escape aman oleh React sebagai teks murni tanpa eksekusi HTML/XSS.

---

## 3. Daftar Temuan Bug Selama QA & Perbaikan yang Diterapkan

Selama eksekusi QA Fase 9, ditemukan dan diperbaiki **6 temuan nyata**:

1. **Sinkronisasi Nama Institusi Aktual pada Sidebar & Favicon SPA**
   - *Temuan:* `GET /api/auth/me` sebelumnya belum menyertakan nama institusi dari pengaturan sistem (`app.institution`) dan `/favicon.svg` belum tersedia di `frontend/public/`.
   - *Perbaikan:* Menambahkan field aditif `institution` & `app_name` pada `me()` di `application/routes/identity.py`, menghubungkannya ke `<AppLayout institutionName={user.institution}>` di `ProtectedRoute.tsx`, menginvalidasi `queryKeys.auth.me()` saat pengaturan disimpan di `SettingsPage.tsx`, dan menyalin `favicon.svg` ke `frontend/public/favicon.svg`.

2. **Kompatibilitas Parent-Child PID `venvlauncher.exe` Windows pada `tests/test_automation.py`**
   - *Temuan:* Pada Python 3.13 Windows `venv`, `.venv\Scripts\python.exe` adalah stub launcher yang melahirkan child `python.exe`, sehingga `WorkerHeartbeat.pid` mencatat PID proses anak Python yang sesungguhnya sementara `Popen.pid` memegang PID launcher.
   - *Perbaikan:* Menambahkan helper `_matches_spawned_pid` berbasis Win32 `CreateToolhelp32Snapshot` pada `tests/test_automation.py` untuk memverifikasi kesamaan PID langsung atau relasi langsung induk-anak pada Windows `venv`. Hasil: **148/148 pengujian Pytest lulus**.

3. **Resolusi Konfigurasi PostCSS & Tailwind Lintas Direktori Kerja (`cwd`)**
   - *Temuan:* Saat Vite dijalankan dari direktori induk `d:\SAAS` (bukan `d:\SAAS\frontend`), `postcss.config.js` dan glob relatif `./src/**/*.{ts,tsx}` pada `tailwind.config.js` gagal menemukan berkas sumber sehingga utility class Tailwind tidak terkompilasi.
   - *Perbaikan:* Mengikat path konfigurasi secara eksplisit menggunakan `fileURLToPath(import.meta.url)` dengan normalisasi POSIX slash pada `frontend/postcss.config.js` dan `frontend/tailwind.config.js`.

4. **Horizontal Overflow pada Viewport Mobile (`390×844`) Akibat `min-width: auto` CSS Grid & SVG Recharts**
   - *Temuan:* Saat viewport diperkecil dari `1366px` ke `390px`, kolom CSS Grid tanpa `min-w-0` dan pembungkus grafik Recharts tanpa `overflow-hidden` menahan lebar kontainer setara lebar SVG sebelumnya (`122px` overflow).
   - *Perbaikan:* Menambahkan `min-w-0` pada `Card`, `StatCard`, serta seluruh kolom grid di `AdminDashboard.tsx`, `LecturerDashboard.tsx`, dan `StudentDashboard.tsx`, serta `min-w-0 overflow-hidden` pada ketiga komponen grafik Recharts. Hasil: **0px horizontal overflow di seluruh viewport & rute**.

5. **Race Condition Event `webglcontextlost` Saat Beralih Mode `3D -> 2D -> 3D`**
   - *Temuan:* Pada `ThreeCanvasShell.tsx`, listener `webglcontextlost` pada elemen `<canvas>` lama tidak dilepas saat unmount ketika pengguna menekan tombol `2D`; saat kanvas lama dibersihkan browser tepat setelah pengguna menekan `Tampilan 3D`, callback lama ikut terpanggil dan mengembalikan tampilan ke `2D` disertai potensi disposal buffer `useGLTF` bersama pada `SaasEmblemModel.tsx`.
   - *Perbaikan:* Menambahkan `mountedRef` + pembersihan `removeEventListener('webglcontextlost', ...)` saat unmount di `ThreeCanvasShell.tsx`, serta melakukan deep-clone `BufferGeometry` dan `Material` per instance pada `SaasEmblemModel.tsx`.

6. **Optimasi Performa Adaptif Software WebGL & Responsivitas Penutupan Modal Tugas**
   - *Temuan:* Konvolusi cubemap `PMREMGenerator` dan render loop `always` membebani CPU pada browser tanpa GPU perangkat keras (SwiftShader/VM), serta `AssignmentFormModal.tsx` menahan penutupan modal hingga seluruh refetch latar selesai.
   - *Perbaikan:* Menambahkan `isSoftwareWebGLRenderer()` di `useWebGLSupport.ts` untuk mengaktifkan frame pacer hemat CPU (`demand` + `dpr=0.75` + bypass PMREM) pada software rasterizer, serta menutup modal segera setelah `POST` sukses sembari melakukan invalidasi query di latar belakang.
