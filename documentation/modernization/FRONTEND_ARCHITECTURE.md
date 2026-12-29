# FRONTEND ARCHITECTURE, DESIGN SYSTEM & THREE.JS (R3F) SPECIFICATION

**Fase:** FASE 2 — Perancangan Arsitektur Baru  
**Target Direktori:** `d:\SAAS\frontend\`  
**Arah Desain:** *Premium Modern SaaS Dashboard* (Profesional, Bersih, Minimalis, Informatif, Responsif, WCAG 2.2 AA)

---

## 1. Pemisahan Lapisan Arsitektur Frontend (Layered Frontend Architecture)

Frontend React dirancang dalam 8 lapisan yang terpisah tegas agar tidak terjadi pencampuran antara logika jaringan, state sesi, aturan tampilan komponen, dan kanvas 3D:

1. **Presentation Layer (`components/ui/`, `components/layout/`, `components/forms/`, `components/tables/`, `components/charts/`):** Komponen UI murni (*stateless / controlled*) yang mengikuti token Design System, mendukung Light/Dark mode, keyboard navigation, dan ARIA attributes.
2. **3D Rendering Layer (`components/three/`):** Kanvas React Three Fiber yang terisolasi di balik `React.lazy`, `Suspense`, `IntersectionObserver`, dan `WebGLErrorBoundary` dengan fallback komponen 2D faktual.
3. **Feature Modules Layer (`features/<domain>/`):** Modul mandiri berbasis domain akademik SAAS (`auth`, `dashboard`, `users`, `students`, `lecturers`, `courses`, `classes`, `attendance`, `assignments`, `grades`, `alerts`, `notifications`, `reports`, `automation`, `logs`, `settings`, `profile`) yang merangkum komponen spesifik fitur, form Zod schema, dan query/mutation hooks-nya.
4. **Routing & Navigation Layer (`routes/`, `layouts/`, `pages/`):** Definisi route React Router yang mempertahankan 100% URL Bahasa Indonesia existing, `ProtectedRoute`, `PasswordChangeGuard`, `PermissionGuard`, dan `UnsavedChangesBlocker`.
5. **Application & Hooks Layer (`hooks/`):** Hook lintas fitur seperti `useAuth`, `usePermission`, `useThemeSync`, `useNotificationPoller`, `useWebAudioAlarm`, `useGlobalSearch`, dan `useDocumentTitle`.
6. **State Management Layer (`stores/`):**
   - **Server State -> TanStack Query:** Seluruh data dari `/api/*` (daftar, detail, rekap dashboard, notifikasi) dikelola di cache TanStack Query, **bukan** diduplikasi di Zustand.
   - **Client / UI State -> Zustand:** Hanya menyimpan `csrfToken` (in-memory), status UI shell (`sidebarCollapsed`, `mobileDrawerOpen`, `commandPaletteOpen`), serta cerminan cepat preferensi tampilan (`theme`, `motion`, `sound`, `browser`) yang disinkronkan dengan `/api/auth/me` dan `/api/preferences`.
7. **Data Access Layer (`services/`):** Instance Axios tunggal (`apiClient`), interceptor CSRF & error normalizer (`ApiError`), fungsi pengunduh blob biner (`downloadBlob`), serta modul service tipis per kelompok endpoint.
8. **Shared Contracts & Utilities (`types/`, `utils/`):** Definisi TypeScript dari `serializers.py`, pemformat angka/tanggal Indonesia (`Intl.NumberFormat('id-ID')`), parser koma desimal (`80,5` -> `80.5`), dan pemetaan badge status.

---

## 2. Diagram 2: Frontend Architecture

```mermaid
flowchart TB
    subgraph RouterLayer["Routing & Guard Layer - src/routes/"]
        Router["AppRouter - React Router\nPath Bahasa Indonesia Identik"]
        AuthGuard["ProtectedRoute & SessionLoader\nGET /api/auth/me"]
        PwdGuard["MustChangePasswordGuard\nRedirect Paksa ke /profil"]
        PermGuard["PermissionGuard\ncan(user, permission)"]
        Router --> AuthGuard --> PwdGuard --> PermGuard
    end

    subgraph ShellLayer["Layouts & Design System - src/layouts/ & src/components/"]
        AppShell["AppLayout\nCollapsible Sidebar + Mobile Drawer + Topbar + Breadcrumb"]
        UIComp["Reusable UI Primitives\nButton, Modal, DataTable, FormField, DropZone, Toast, Badge"]
        Charts2D["2D Analytics\nRecharts Responsive Wrappers"]
        Three3D["3D Layer - Lazy Loaded\nR3F Canvas + Drei + WebGLErrorBoundary"]
    end

    subgraph FeatureLayer["Modular Feature Domains - src/features/"]
        F_Auth["auth & profile\nLogin, Password, Photo Cropper, Prefs"]
        F_Dash["dashboard\nAdminDashboard, LecturerDashboard, StudentDashboard"]
        F_Master["users, students, lecturers, courses, classes\nCRUD, Account Creation, 2-Step Excel Import, Semesters, Enrollments"]
        F_Acad["attendance, assignments, grades\nMeetings, Roster Sheet, Submissions, Grading, Composition 100%"]
        F_Ops["alerts, notifications, reports, automation, logs, settings\nAck/Resolve, Polling Alarm, PDF/XLSX Export, Worker Control"]
    end

    subgraph StateData["State & Data Access Layer"]
        TQ["TanStack Query v5\nQuery & Mutation Hooks + Cache Invalidation"]
        ZS["Zustand Stores\nuiStore, csrfStore, preferencesStore"]
        AX["Centralized Axios Client\nCSRF Interceptor + Standardized ApiError + Blob Downloader"]
    end

    PermGuard --> AppShell
    AppShell --> FeatureLayer
    FeatureLayer --> UIComp
    FeatureLayer --> Charts2D
    F_Auth -. "Suspense Lazy" .-> Three3D
    F_Dash -. "Suspense Lazy" .-> Three3D

    FeatureLayer --> TQ
    FeatureLayer --> ZS
    TQ --> AX
    ZS --> AX
```

---

## 3. Struktur Folder Final (`frontend/`)

Struktur ini mengadaptasi referensi Master Prompt Bagian 7 dan menyesuaikannya secara presisi dengan modul aktual SAAS hasil audit (menambahkan `alerts`, `profile`, `logs`, `settings`, serta menyatukan `semesters` & `enrollments` di bawah `classes` dan `submissions` di bawah `assignments` sesuai desain backend Flask agar tidak terjadi duplikasi semu):

```text
frontend/
├── public/
│   └── favicon.svg                   # Ikon berlapis emerald SAAS
├── src/
│   ├── assets/
│   │   ├── fonts/                    # Plus Jakarta Sans & Inter (woff2 lokal / fallback bersih)
│   │   ├── images/                   # campus-day.webp, campus-night.webp, campus-depth.webp
│   │   └── models/                   # Aset GLB ringan terkompresi (academic/campus elements)
│   ├── components/
│   │   ├── ui/                       # 26 komponen primitif Design System (Button, Input, Select, Modal,
│   │   │                             # Drawer, Dropdown, Tabs, Badge, Avatar, Card, StatCard, Tooltip,
│   │   │                             # Switch, Checkbox, Radio, SegmentedControl, PresenceMeter,
│   │   │                             # Toast, Skeleton, EmptyState, ErrorState, ConfirmDialog, SecretDialog)
│   │   ├── layout/                   # Sidebar, Topbar, Breadcrumb, PageHeader, GlobalSearch,
│   │   │                             # NotificationPopover, UserProfileMenu
│   │   ├── forms/                    # FormField, DecimalInput (dukungan koma id-ID), DropZone,
│   │   │                             # DateTimeInput, SearchInput, UnsavedSaveBar
│   │   ├── tables/                   # DataTable (TanStack Table + Responsive Mobile Card Mode),
│   │   │                             # PaginationBar, TableToolbar
│   │   ├── charts/                   # AttendanceTrendChart, ClassComparisonBarChart,
│   │   │                             # GradeDistributionChart, ProgressRing
│   │   └── three/                    # Lapisan khusus 3D (Three.js + R3F + Drei)
│   │       ├── scenes/               # LoginCampusScene.tsx, AdminAttendanceScene.tsx
│   │       ├── models/               # CampusMonumentModel.tsx / GLB loaders
│   │       ├── components/           # ThreeCanvasShell.tsx, WebGLErrorBoundary.tsx,
│   │       │                         # GlassAttendanceBar.tsx, ThresholdPlane.tsx, AmbientParticles.tsx
│   │       ├── materials/            # DepthParallaxMaterial.ts, GlassBarMaterial.tsx
│   │       ├── lights/               # StudioAcademicLights.tsx
│   │       ├── controls/             # GentleCameraRig.tsx
│   │       ├── hooks/                # useWebGLSupport.ts, useInViewport.ts, useEffectiveMotion.ts
│   │       └── utils/                # webglDetect.ts, disposeThree.ts
│   ├── features/
│   │   ├── authentication/           # LoginForm, LoginHero, useAuthQueries, authSchemas
│   │   ├── dashboard/                # AdminDashboard, LecturerDashboard, StudentDashboard, FlatBars2D
│   │   ├── users/                    # UsersTable, UserFormModal, ResetPasswordFlow
│   │   ├── students/                 # StudentsTable, StudentDetail, StudentFormModal, StudentImportModal
│   │   ├── lecturers/                # LecturersTable, LecturerDetail, LecturerFormModal
│   │   ├── courses/                  # CoursesTable, CourseFormModal
│   │   ├── classes/                  # ClassesTable, SemestersTab, ClassWorkspace (5 tabs), EnrollCandidatesModal
│   │   ├── attendance/               # MeetingsTab, RosterSheetTab, AttendanceRecapTab, MeetingFormModal
│   │   ├── assignments/              # AssignmentsTable, AssignmentDetail, AssignmentFormModal,
│   │   │                             # StudentSubmissionCard, LecturerGradingTable
│   │   ├── grades/                   # GradesOverviewTable, ClassGradeSheet, CompositionModal,
│   │   │                             # GradeHistoryModal, TwoStepFileImportModal, WeightDistributionBar
│   │   ├── alerts/                   # AlertsTable, AlertDetailModal, ResolveAlertModal
│   │   ├── notifications/            # NotificationsInboxTab, EmailDeliveriesTab, DeliveryLogsModal
│   │   ├── reports/                  # ReportsCatalogCard, DailyReportsCard
│   │   ├── automation/               # WorkerStatusBanner, JobsScheduleTab, InboxFilesTab, ExecutionRunsTab
│   │   ├── logs/                     # ActivityLogsTable
│   │   ├── settings/                 # SystemSettingsForm, GradeScalesEditor
│   │   └── profile/                  # IdentityCard, ChangePasswordCard, AppearanceAlarmCard, PhotoCropperModal
│   ├── hooks/                        # useAuth.ts, usePermission.ts, useNotificationPoller.ts,
│   │                                 # useWebAudioAlarm.ts, useDirtyBlocker.ts, useDebounce.ts
│   ├── layouts/                      # AppLayout.tsx, AuthLayout.tsx
│   ├── pages/                        # 21 thin page wrappers untuk route-level React.lazy() code-splitting
│   ├── routes/                       # index.tsx, ProtectedRoute.tsx, menuConfig.ts
│   ├── services/                     # apiClient.ts, csrf.ts, errorHandler.ts, + modul API per domain
│   ├── stores/                       # uiStore.ts, csrfStore.ts, preferencesStore.ts, toastStore.ts
│   ├── types/                        # api.ts (amplop & error), domain.ts (18 tipe serializer), rbac.ts
│   ├── utils/                        # format.ts (id-ID), decimal.ts, celebrate.ts, badges.ts, safeRedirect.ts
│   ├── test/                         # setup.ts, testUtils.tsx, mockFactories.ts
│   ├── index.css                     # Tailwind directives + CSS Variables Design Tokens (Light & Dark)
│   ├── App.tsx                       # Providers: QueryClientProvider, ThemeSync, ToastViewport, AppRouter
│   └── main.tsx                      # React root mount
├── e2e/                              # Playwright E2E test specs
├── index.html                        # Entry HTML + inline anti-FOUC theme script (saas-tema)
├── package.json
├── tsconfig.json
├── vite.config.ts                    # Proxy /api & /healthz -> http://127.0.0.1:5000 + manualChunks + Vitest
└── playwright.config.ts
```

---

## 4. Spesifikasi Design System (*Premium Modern SaaS Dashboard*)

### A. Sistem Token Warna (Light Mode & Dark Mode — WCAG 2.2 AA)

Menggunakan palet dasar **Slate / Navy** yang bersih dan otoritatif dengan aksen utama **Emerald** (selaras dengan logo SAAS & warna laporan PDF/Excel `#0B6B4F`), ditambah indikator halus identitas peran pada badge/header tanpa memecah konsistensi antar-halaman:

| Token Semantik | Light Mode | Dark Mode | Kegunaan & Rasio Kontras |
|---|---|---|---|
| `--bg-canvas` | `#F8FAFC` (Slate 50) | `#0B1120` (Deep Navy/Slate 950) | Latar utama halaman |
| `--bg-surface` | `#FFFFFF` (White) | `#111827` (Slate 900) | Permukaan kartu, tabel, form |
| `--bg-elevated` | `#FFFFFF` | `#1E293B` (Slate 800) | Modal, popover, dropdown, sticky bar |
| `--bg-sunken` | `#F1F5F9` (Slate 100) | `#0F172A` (Slate 925) | Header tabel, dropzone, skeleton base |
| `--text-primary` | `#0F172A` (Slate 900) | `#F1F5F9` (Slate 100) | Teks utama (Kontras `> 15:1`) |
| `--text-secondary` | `#475569` (Slate 600) | `#94A3B8` (Slate 400) | Subjudul, label metadata (Kontras `>= 5.7:1` AA) |
| `--border-subtle` | `#E2E8F0` (Slate 200) | `#1E293B` (Slate 800) | Garis pembatas kartu & baris tabel |
| `--border-strong` | `#CBD5E1` (Slate 300) | `#334155` (Slate 700) | Border kontrol input & tombol sekunder |
| `--primary` (Slate/Navy) | `#0F172A` | `#E2E8F0` | Aksi struktural & navigasi tegas |
| `--brand` (Emerald) | `#059669` / `#047857` | `#34D399` / `#10B981` | CTA utama, indikator progres aktif, identitas SAAS (teks tombol `#FFFFFF` pada `#047857` = `5.4:1` AA) |
| `--status-success` | Teks `#065F46`, Bg `#ECFDF5` | Teks `#6EE7B7`, Bg `#064E3B/40` | Zona kehadiran `aman`, status `Lulus`, `Sent`, `Berhasil` |
| `--status-warning` | Teks `#92400E`, Bg `#FFFBEB` | Teks `#FCD34D`, Bg `#78350F/40` | Zona `mendekati`, alert `Warning`, `Izin/Sakit`, `Retrying` |
| `--status-danger` | Teks `#991B1B`, Bg `#FEF2F2` | Teks `#FCA5A5`, Bg `#7F1D1D/40` | Zona `kurang`, alert `Critical`, `Alpa`, `Gagal`, tombol Hapus |
| `--status-info` | Teks `#1E40AF`, Bg `#EFF6FF` | Teks `#93C5FD`, Bg `#1E3A8A/40` | Alert `Information`, `Terjadwal`, `Pending`, `Queued` |
| `--focus-ring` | `#059669` (2px offset) | `#34D399` (2px offset) | Indikator fokus keyboard jelas di semua elemen interaktif |

**Aksen Kontekstual Peran (Halus & Konsisten):**
- `admin`: Badge peran & highlight aksen **Emerald** (`#047857`).
- `dosen`: Badge peran & aksen hero dashboard **Ocean Blue / Teal** (`#0369A1`).
- `mahasiswa`: Badge peran & aksen hero dashboard **Fresh Emerald / Teal** (`#059669`).
Seluruh komponen form, tabel, modal, topbar, dan tipografi menggunakan standar desain yang **100% seragam** di semua peran.

### B. Tipografi
- **Heading & Brand:** `Plus Jakarta Sans` (`600` SemiBold, `700` Bold, `letter-spacing: -0.02em`).
- **Body, Form, Tabel & Angka:** `Inter` dengan `font-variant-numeric: tabular-nums` pada seluruh kolom NIM, NIDN, persentase, nilai, durasi ms, dan jam agar angka sejajar vertikal.
- **Hierarki Ukuran:**
  - Page Title (`h1`): `1.5rem` (24px) / `1.75rem` desktop, `line-height: 1.25`
  - Card / Section Heading (`h2`): `1.0625rem` (17px), `font-weight: 600`
  - Subheading (`h3`): `0.9375rem` (15px), `font-weight: 600`
  - Body & Input: `0.9375rem` (15px), `line-height: 1.55`
  - Table Cell & Label: `0.875rem` (14px)
  - Caption & Metadata: `0.75rem`–`0.8125rem` (12–13px)

### C. Layout & App Shell Responsif
- **Sidebar:**
  - **Expanded (`260px`):** Menampilkan logo SAAS + nama institusi (`app.institution` / konteks), grup menu sesuai role (`Ringkasan`, `Akademik`, `Operasional`, `Sistem`), dan tombol lipat sidebar.
  - **Collapsed (`72px`):** Hanya menampilkan ikon Lucide dengan `Tooltip` nama menu saat hover/focus untuk memaksimalkan ruang tabel lebar seperti Lembar Nilai & Daftar Hadir.
  - **Mobile Drawer (`< 1024px`):** Slide-over drawer dengan backdrop scrim, fokus terkunci (*focus trap*), dan penutupan otomatis saat berpindah route atau menekan `Escape`.
- **Topbar Sticky:** Tombol toggle menu/collapse, Breadcrumb dinamis, Global Search (`Ctrl+K` / klik langsung), Theme Switcher (`terang`/`gelap`/`sistem`), Notification Bell dengan counter badge + kontrol mute cepat, serta User Profile Dropdown (Avatar foto/inisial, nama, peran, link `/profil`, dan tombol Keluar).
- **Breakpoint Responsif:** Mobile (`360px–639px`), Tablet (`640px–1023px`), Laptop (`1024px–1439px`), Desktop Lebar (`>= 1440px`). Tabel kompleks mendukung `overflow-x-auto` yang rapi di tablet serta mode kartu terstruktur (*responsive stacked card view*) pada ponsel sempit agar bebas horizontal overflow halaman.

### D. Standar State Komponen UI Reusable
Setiap komponen interaktif memiliki 6 state eksplisit: `default`, `hover`, `focus-visible`, `active/pressed`, `disabled`, dan `loading/aria-busy` (atau `invalid/aria-invalid` beserta `aria-describedby` pesan error untuk komponen input).

---

## 5. Diagram 8: Three.js & React Three Fiber Integration Architecture

```mermaid
flowchart TB
    subgraph Trigger["Halaman Pemakai 3D - Selektif"]
        P_Login["LoginPage (/login)\n3D Campus Experience"]
        P_Admin["AdminDashboard (/)\n3D Class Attendance Glass Analytics"]
    end

    subgraph Guard["Optimization & Safety Wrapper - ThreeCanvasShell"]
        Lazy["React.lazy() + Suspense\nChunk vendor-three Terpisah"]
        Detect["useWebGLSupport() + useInViewport()\nCek WebGL & IntersectionObserver"]
        MotionPref["useEffectiveMotion()\nuser_preferences.motion & OS prefers-reduced-motion"]
        ErrBound["WebGLErrorBoundary + onContextLost\nTangkap Error GPU / Driver"]
        Fallback2D["Fallback Visual 2D Faktual\nLogin: Ilustrasi Kampus Siang/Malam\nDashboard: FlatBars2D dengan Data & Batas Sama"]
        Lazy --> Detect --> MotionPref --> ErrBound
        Detect -- "WebGL Tidak Tersedia" --> Fallback2D
        ErrBound -- "Context Lost / Error" --> Fallback2D
    end

    subgraph R3F["React Three Fiber Canvas (dpr=[1, 1.5], powerPreference='low-power')"]
        Loop["Adaptive Frameloop\nframeloop='demand' saat dijeda/minimal\nPause saat tab hidden / keluar viewport"]
        LoginScene["LoginCampusScene\nDepth-Displaced Campus Shader Plane +\nFloating Geometric Academic Nodes + Day/Night Lighting"]
        DashScene["AdminAttendanceScene\nData Aktual GET /api/dashboard:\nGlassAttendanceBar per Kelas + ThresholdPlane +\nRaycaster Hover Tooltip + Klik ke /kelas/:id +\nFilter/Paging Kelas > 12"]
        Dispose["Unmount Cleanup Hook\ndispose() Geometry, Material, Texture, Listener"]
        Loop --> LoginScene
        Loop --> DashScene
        LoginScene --> Dispose
        DashScene --> Dispose
    end

    P_Login --> Lazy
    P_Admin --> Lazy
    ErrBound -- "WebGL Siap" --> Loop
```

### Evaluasi & Rencana Upgrade Lapisan 3D Existing
1. **3D Login Experience (`LoginCampusScene.tsx` — Evolusi dari `scenes/campus.js`):**
   - **Yang Dipertahankan:** Aset karya asli `campus-day.webp`, `campus-night.webp`, dan `campus-depth.webp` beserta shader *depth-parallax* ringan yang berubah otomatis mengikuti mode Terang (siang) dan Gelap (malam) karena sangat ikonik dan berkinerja tinggi.
   - **Yang Ditingkatkan dengan R3F & Drei:** Dibungkus dalam `<Canvas>` R3F dengan pencahayaan ambient lembut, partikel cahaya halus, dan struktur geometris akademik mengambang yang tidak menutupi kontras teks maupun mengganggu fokus form login, lengkap dengan pembersihan resource otomatis saat berpindah ke dashboard setelah login berhasil.
2. **3D Dashboard Analytics (`AdminAttendanceScene.tsx` — Evolusi dari `scenes/bars.js`):**
   - **100% Data Aktual:** Tinggi, warna zona (`aman` emerald, `mendekati` amber, `kurang` coral/red), jumlah peserta berisiko, dan tinggi bidang ambang batas (`threshold%`) diambil langsung dari `GET /api/dashboard` (`data.attendance.classes` & `data.threshold`). **Tidak ada angka fiktif.**
   - **Perbaikan Batas 12 Kelas (`TD-12`):** Bila semester aktif memiliki lebih dari 12 kelas yang sudah memiliki presensi, komponen menyediakan pemilih halaman/kelompok kelas (mis. 12 kelas per tampilan, diurutkan dari kehadiran terendah/paling berisiko atau abjad) sehingga visualisasi 3D tetap tajam, proporsional, dan tidak pernah mati mendadak pada kampus berskala besar, disertai tombol pengalih ke tampilan tabel/batang 2D kapan saja.
   - **Kontrol & Aksesibilitas:** Mendukung hover tooltip detail kelas, klik balok menuju `/kelas/:id`, kontrol kamera terarah (*damped pointer/orbit terbatas*), tombol *Jeda/Putar Animasi* yang tersimpan ke `PUT /api/preferences`, serta `aria-label` ringkasan tekstual seluruh data kelas bagi pembaca layar.
