# API INTEGRATION SPECIFICATION — REACT SPA <-> FLASK REST API

**Fase:** FASE 2 — Perancangan Arsitektur Baru  
**Acuan Kontrak:** [API_INVENTORY.md](./API_INVENTORY.md) (99 Endpoint Eksisting + 1 Endpoint Bootstrap CSRF `GET /api/auth/csrf`)  
**Stack Komunikasi:** Axios + TanStack Query v5 + Zustand (`csrfStore`) + TypeScript Strict Interfaces

---

## 1. Diagram 5: API Communication Flow

```mermaid
sequenceDiagram
    autonumber
    actor User as Pengguna (Browser)
    participant Comp as React Component / Form
    participant TQ as TanStack Query (Query/Mutation)
    participant Axios as Axios Client & Interceptors
    participant Proxy as Vite Proxy / Nginx (Same-Origin)
    participant Flask as Flask @endpoint & Services
    participant DB as MySQL 8.0

    User->>Comp: Buka Halaman / Submit Form
    Comp->>TQ: useQuery() / useMutation()
    TQ->>Axios: Request (/api/...)

    alt Metode Mutasi (POST / PUT / DELETE) & Token CSRF Kosong
        Axios->>Proxy: GET /api/auth/csrf
        Proxy->>Flask: generate_csrf()
        Flask-->>Axios: 200 { data: { csrf_token } }
        Note over Axios: Simpan csrf_token di csrfStore (in-memory)
    end

    Axios->>Proxy: HTTP Request + Cookie Sesi + Header X-CSRFToken
    Proxy->>Flask: Forward ke 127.0.0.1:5000
    Flask->>DB: Query / Transaksi (Scope per Role)
    DB-->>Flask: Hasil Baris Data

    alt Respons Sukses (200 / 201 / 202)
        Flask-->>Axios: JSON { data, meta? } atau Binary Blob
        Axios-->>TQ: Unwrap payload -> ApiResult<T>
        Note over TQ: Invalidate Query Keys terkait
        TQ-->>Comp: Data terketik penuh (TypeScript)
        Comp-->>User: Render UI / Toast Sukses
    else Error 400 csrf_failed (Sesi Berotasi)
        Flask-->>Axios: 400 { error: { code: "csrf_failed" } }
        Axios->>Flask: GET /api/auth/csrf (Refresh 1x)
        Axios->>Flask: Retry Request Asli 1x dengan Token Baru
    else Error 401 unauthorized (Bukan pada /api/auth/login)
        Flask-->>Axios: 401 { error: { code: "unauthorized" } }
        Note over Axios: Bersihkan cache sesi -> Redirect ke /login?next=<path>
    else Error 422 validation_error / 409 conflict / 403 forbidden
        Flask-->>Axios: { error: { code, message, fields } }
        Axios-->>TQ: Throw ApiError(status, code, message, fields)
        TQ-->>Comp: Map error.fields ke React Hook Form / Toast Alert
    end
```

---

## 2. Desain Centralized API Client (`frontend/src/services/apiClient.ts`)

### A. Konfigurasi Axios
- `baseURL`: `"/api"` (selalu relatif terhadap origin aktif sehingga melewati Vite Proxy di `:5173` saat development dan Nginx di `:443` saat production).
- `withCredentials`: `true` (mengirim cookie sesi `HttpOnly` `SameSite=Lax` secara konsisten).
- `timeout`:
  - `15_000` ms (15 detik) untuk permintaan JSON standar.
  - `60_000` ms (60 detik) untuk unggahan berkas Excel/CSV/lampiran tugas dan unduhan laporan PDF/Excel besar.
- `headers`: `Accept: "application/json"`. Untuk payload `FormData`, header `Content-Type` dibiarkan diatur otomatis oleh browser (termasuk `boundary` multipart).

### B. Standarisasi Penanganan Error (`ApiError`)

Seluruh kegagalan HTTP maupun kegagalan jaringan dinormalisasi menjadi satu kelas `ApiError`:

```typescript
export interface ApiErrorPayload {
  code: string;
  message: string;
  fields: Record<string, string>;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Record<string, string>;

  constructor(status: number, payload: Partial<ApiErrorPayload>) {
    super(payload.message ?? 'Permintaan tidak dapat diproses.');
    this.name = 'ApiError';
    this.status = status;
    this.code = payload.code ?? 'unknown_error';
    this.fields = payload.fields ?? {};
  }
}
```

### C. Matriks Penanganan Seluruh Kode Status HTTP & Error Jaringan

| Kondisi / HTTP Status | Sumber di Flask | Perilaku di Axios & React UI |
|---|---|---|
| **`400` (`csrf_failed`)** | `CSRFError` handler di `application/__init__.py` | Interceptor memanggil `GET /api/auth/csrf` satu kali dan mengulang permintaan asli (`_csrfRetried = true`). Bila tetap gagal, tampilkan toast pembaruan sesi. |
| **`400` (`bad_request`)** | `AppError` (salah sandi, akun terkunci 15m, akun nonaktif, presensi masa depan/batal) | Tampilkan `error.message` pada banner form (mis. form Login + efek *shake*) atau toast peringatan. **Tidak** melakukan redirect paksa ke `/login`. |
| **`401` (`unauthorized`)** | `Unauthorized` di `utils/api.py` (sesi kedaluwarsa / `session_version` naik / akun dinonaktifkan) | Hapus cache `['auth', 'me']` di TanStack Query dan arahkan ke `/login?next=<encodedCurrentPath>` (kecuali bila pengguna memang sedang berada di `/login`). |
| **`403` (`forbidden`)** | `Forbidden` (peran tidak punya izin, atau belum mengganti `must_change_password`) | Bila `me.must_change_password === true`, arahkan otomatis ke `/profil`. Selain itu tampilkan `ErrorState` izin ditolak atau toast error. |
| **`404` (`not_found`)** | `NotFound` (ID tidak ada atau berada di luar cakupan `repositories/scope.py`) | Pada query halaman detail (`/mahasiswa/:id`, `/kelas/:id`, `/tugas/:id`), render komponen `EmptyState / NotFoundState` dengan tombol kembali. |
| **`409` (`conflict`)** | `Conflict` / `IntegrityError` (hapus data ber-riwayat, kuota kelas penuh, tugas sudah dinilai, job manual masih jalan) | Tampilkan `error.message` jelas pada dialog/toast tanpa menutup modal bila pengguna masih bisa memperbaiki pilihan. |
| **`413` (`request_entity_too_large`)** | `MAX_CONTENT_LENGTH` (berkas > 11 MB) | Tampilkan pesan ukuran berkas melampaui batas sebelum/saat unggah. |
| **`422` (`validation_error`)** | `ValidationError` di `utils/validation.py` | Petakan setiap pasangan `key: message` di `error.fields` langsung ke `form.setError(key, { message })` pada React Hook Form dan fokuskan field pertama yang bermasalah. |
| **`429` (`too_many_requests`)** | Rate limit dari reverse proxy Nginx (bila diaktifkan di produksi) | Tampilkan pesan tunggu beberapa saat tanpa retry otomatis agresif. |
| **`500` (`server_error`)** | `Exception` tak terduga (sudah dicatat ke `logs/web.log` & `activity_logs`) | Tampilkan `ErrorState` ramah pengguna dilengkapi tombol **Coba Lagi** (`refetch()`). |
| **Network Error / Timeout (`status = 0`)** | Server Flask mati / koneksi terputus / `ECONNABORTED` | Tampilkan pesan `"Server tidak bisa dihubungi atau waktu permintaan habis. Periksa koneksi Anda lalu coba lagi."` |

### D. Penanganan Unduhan Berkas Biner (`downloadFile`)
Endpoint unduhan (`/students/export`, `/students/import/template`, `/imports/template/:kind/:classId`, `/imports/:id/report`, `/attendance/meetings/:id/export`, `/submissions/:id/file`, `/reports/:kind`, `/reports/daily/:name`) dipanggil dengan `responseType: 'blob'`.
- Apabila respons gagal (mis. `403`/`404`/`422`), `Blob` bertipe `application/json` dibaca dengan `await blob.text()` lalu di-parse menjadi `ApiError` agar pesan error asli Flask tetap tampil akurat di toast!
- Apabila sukses, nama berkas diekstrak dari header `Content-Disposition` dan diunduh menggunakan `URL.createObjectURL(blob)` + `URL.revokeObjectURL` setelah 10 detik.

---

## 3. Hierarki Query Keys TanStack Query (`queryKeys.ts`)

Hierarki kunci terstruktur memastikan invalidasi cache antar-modul selalu sinkron (contoh: menyimpan nilai tugas otomatis menginvalidasi detail tugas, rekap nilai kelas, dan ringkasan dashboard):

- `['auth', 'me']`
- `['dashboard']`
- `['users', params]`
- `['students', 'list', params]`, `['students', 'programs']`, `['students', 'detail', id]`
- `['lecturers', 'list', params]`, `['lecturers', 'detail', id]`
- `['courses', 'list', params]`
- `['semesters', 'list', params]`
- `['classes', 'list', params]`, `['classes', 'detail', id]`
- `['enrollments', 'list', params]`, `['enrollments', 'candidates', params]`
- `['attendance', 'recap', params]`, `['attendance', 'meetings', classId]`, `['attendance', 'sheet', meetingId]`
- `['assignments', 'list', params]`, `['assignments', 'detail', id]`, `['assignments', 'submissions', id]`
- `['grades', 'list', params]`, `['grades', 'components', classId]`, `['grades', 'history', enrollmentId]`
- `['alerts', 'list', params]`, `['alerts', 'detail', id]`
- `['notifications', 'list', params]`, `['notifications', 'poll']`, `['notifications', 'deliveries', params]`, `['notifications', 'delivery', id]`
- `['reports', 'daily']`
- `['automation', 'overview']`, `['automation', 'runs', params]`, `['automation', 'files', params]`
- `['logs', params]`
- `['settings']`

---

## 4. Pemetaan Lengkap 100 Endpoint ke Service & Hooks Frontend

### A. Auth, Profile & Users (`services/authService.ts` & `services/usersService.ts`)
| Endpoint Flask | Service Function | Hook React | Invalidasi Cache Saat Sukses |
|---|---|---|---|
| `GET /api/auth/csrf` *(baru)* | `authService.getCsrf()` | Dipanggil otomatis oleh `apiClient` | Simpan ke `csrfStore` |
| `POST /api/auth/login` | `authService.login(dto)` | `useLoginMutation()` | Segarkan CSRF + set `['auth', 'me']` |
| `POST /api/auth/logout` | `authService.logout()` | `useLogoutMutation()` | `queryClient.clear()` + segarkan CSRF |
| `GET /api/auth/me` | `authService.me()` | `useCurrentUserQuery()` | Sinkronkan `preferencesStore` |
| `PUT /api/auth/password` | `authService.changePassword(dto)` | `useChangePasswordMutation()` | Segarkan CSRF + invalidate `['auth', 'me']` |
| `PUT /api/preferences` | `authService.savePreferences(dto)` | `useUpdatePreferencesMutation()` | Update `preferencesStore` & `['auth', 'me']` |
| `PUT /api/profile/photo` | `authService.uploadPhoto(file)` | `useUploadPhotoMutation()` | Invalidate `['auth', 'me']` |
| `DELETE /api/profile/photo` | `authService.deletePhoto()` | `useDeletePhotoMutation()` | Invalidate `['auth', 'me']` |
| `GET /api/photos/:userId` | Dipakai langsung pada `<img src={user.photo} />` | Komponen `<Avatar />` | Cache-busted otomatis oleh `?v=<hash12>` dari server |
| `GET /api/users` | `usersService.list(params)` | `useUsersQuery(params)` | - |
| `POST /api/users` | `usersService.create(dto)` | `useCreateUserMutation()` | `['users']`, `['logs']` |
| `PUT /api/users/:id` | `usersService.update(id, dto)` | `useUpdateUserMutation()` | `['users']`, `['auth', 'me']` |
| `POST /api/users/:id/reset-password` | `usersService.resetPassword(id)` | `useResetPasswordMutation()` | `['users']` |
| `DELETE /api/users/:id` | `usersService.remove(id)` | `useDeleteUserMutation()` | `['users']`, `['students']`, `['lecturers']` |

### B. Students & Lecturers (`services/studentsService.ts` & `services/lecturersService.ts`)
| Endpoint Flask | Service Function | Hook React | Invalidasi Cache Saat Sukses |
|---|---|---|---|
| `GET /api/students` | `studentsService.list(params)` | `useStudentsQuery(params)` | - |
| `GET /api/students/programs` | `studentsService.programs()` | `useStudentProgramsQuery()` | - |
| `GET /api/students/:id` | `studentsService.detail(id)` | `useStudentDetailQuery(id)` | - |
| `POST /api/students` | `studentsService.create(dto)` | `useCreateStudentMutation()` | `['students']`, `['dashboard']` |
| `PUT /api/students/:id` | `studentsService.update(id, dto)` | `useUpdateStudentMutation()` | `['students']`, `['dashboard']` |
| `DELETE /api/students/:id` | `studentsService.remove(id)` | `useDeleteStudentMutation()` | `['students']`, `['users']`, `['dashboard']` |
| `POST /api/students/:id/account` | `studentsService.createAccount(id)` | `useCreateStudentAccountMutation()` | `['students']`, `['users']` |
| `GET /api/students/export` | `studentsService.exportXlsx()` | `useDownloadAction()` | - |
| `GET /api/students/import/template` | `studentsService.downloadTemplate()` | `useDownloadAction()` | - |
| `POST /api/students/import` | `studentsService.checkImport(file)` | `useCheckStudentImportMutation()` | - |
| `POST /api/students/import/:id/commit` | `studentsService.commitImport(id)` | `useCommitStudentImportMutation()` | `['students']`, `['dashboard']` |
| `GET /api/lecturers` | `lecturersService.list(params)` | `useLecturersQuery(params)` | - |
| `GET /api/lecturers/:id` | `lecturersService.detail(id)` | `useLecturerDetailQuery(id)` | - |
| `POST /api/lecturers` | `lecturersService.create(dto)` | `useCreateLecturerMutation()` | `['lecturers']`, `['dashboard']` |
| `PUT /api/lecturers/:id` | `lecturersService.update(id, dto)` | `useUpdateLecturerMutation()` | `['lecturers']`, `['classes']`, `['dashboard']` |
| `DELETE /api/lecturers/:id` | `lecturersService.remove(id)` | `useDeleteLecturerMutation()` | `['lecturers']`, `['users']`, `['dashboard']` |
| `POST /api/lecturers/:id/account` | `lecturersService.createAccount(id)` | `useCreateLecturerAccountMutation()` | `['lecturers']`, `['users']` |

### C. Courses, Semesters, Classes & Enrollments (`services/academicService.ts`)
| Endpoint Flask | Service Function | Hook React | Invalidasi Cache Saat Sukses |
|---|---|---|---|
| `GET /api/courses` | `academicService.listCourses(params)` | `useCoursesQuery(params)` | - |
| `POST /api/courses` | `academicService.createCourse(dto)` | `useCreateCourseMutation()` | `['courses']`, `['dashboard']` |
| `PUT /api/courses/:id` | `academicService.updateCourse(id, dto)` | `useUpdateCourseMutation()` | `['courses']`, `['classes']`, `['dashboard']` |
| `DELETE /api/courses/:id` | `academicService.deleteCourse(id)` | `useDeleteCourseMutation()` | `['courses']`, `['dashboard']` |
| `GET /api/semesters` | `academicService.listSemesters(params)` | `useSemestersQuery(params)` | - |
| `POST /api/semesters` | `academicService.createSemester(dto)` | `useCreateSemesterMutation()` | `['semesters']`, `['classes']`, `['dashboard']`, `['auth', 'me']` |
| `PUT /api/semesters/:id` | `academicService.updateSemester(id, dto)` | `useUpdateSemesterMutation()` | `['semesters']`, `['classes']`, `['dashboard']`, `['auth', 'me']` |
| `DELETE /api/semesters/:id` | `academicService.deleteSemester(id)` | `useDeleteSemesterMutation()` | `['semesters']` |
| `GET /api/classes` | `academicService.listClasses(params)` | `useClassesQuery(params)` | - |
| `GET /api/classes/:id` | `academicService.getClass(id)` | `useClassDetailQuery(id)` | - |
| `POST /api/classes` | `academicService.createClass(dto)` | `useCreateClassMutation()` | `['classes']`, `['courses']`, `['dashboard']` |
| `PUT /api/classes/:id` | `academicService.updateClass(id, dto)` | `useUpdateClassMutation()` | `['classes']`, `['courses']`, `['dashboard']` |
| `DELETE /api/classes/:id` | `academicService.deleteClass(id)` | `useDeleteClassMutation()` | `['classes']`, `['courses']`, `['dashboard']` |
| `GET /api/enrollments` | `academicService.listEnrollments(params)` | `useEnrollmentsQuery(params)` | - |
| `GET /api/enrollments/candidates` | `academicService.listCandidates(params)` | `useEnrollmentCandidatesQuery(params)` | - |
| `POST /api/enrollments` | `academicService.enroll(dto)` | `useEnrollStudentsMutation()` | `['enrollments']`, `['classes']`, `['grades']`, `['attendance']`, `['dashboard']` |
| `DELETE /api/enrollments/:id` | `academicService.unenroll(id)` | `useUnenrollStudentMutation()` | `['enrollments']`, `['classes']`, `['alerts']`, `['dashboard']` |

### D. Attendance, Meetings, Assignments, Grading & File Imports (`attendanceService.ts`, `assignmentsService.ts`, `gradesService.ts`)
| Endpoint Flask | Service Function | Hook React | Invalidasi Cache Saat Sukses |
|---|---|---|---|
| `GET /api/attendance` | `attendanceService.recap(params)` | `useAttendanceRecapQuery(params)` | - |
| `GET /api/attendance/classes/:classId/meetings` | `attendanceService.listMeetings(classId)` | `useClassMeetingsQuery(classId)` | - |
| `POST /api/attendance/classes/:classId/meetings` | `attendanceService.createMeeting(classId, dto)` | `useCreateMeetingMutation()` | `['attendance', 'meetings']`, `['dashboard']` |
| `PUT /api/attendance/meetings/:id` | `attendanceService.updateMeeting(id, dto)` | `useUpdateMeetingMutation()` | `['attendance']`, `['alerts']`, `['dashboard']` |
| `DELETE /api/attendance/meetings/:id` | `attendanceService.deleteMeeting(id)` | `useDeleteMeetingMutation()` | `['attendance', 'meetings']`, `['dashboard']` |
| `GET /api/attendance/meetings/:id` | `attendanceService.getSheet(id)` | `useMeetingSheetQuery(id)` | - |
| `PUT /api/attendance/meetings/:id/records` | `attendanceService.saveRecords(id, dto)` | `useSaveAttendanceMutation()` | `['attendance']`, `['alerts']`, `['notifications']`, `['dashboard']` |
| `GET /api/attendance/meetings/:id/export` | `attendanceService.exportSheet(id, format)` | `useDownloadAction()` | - |
| `GET /api/assignments` | `assignmentsService.list(params)` | `useAssignmentsQuery(params)` | - |
| `GET /api/assignments/:id` | `assignmentsService.detail(id)` | `useAssignmentDetailQuery(id)` | - |
| `POST /api/assignments` | `assignmentsService.create(dto)` | `useCreateAssignmentMutation()` | `['assignments']`, `['grades']`, `['alerts']`, `['dashboard']` |
| `PUT /api/assignments/:id` | `assignmentsService.update(id, dto)` | `useUpdateAssignmentMutation()` | `['assignments']`, `['grades']`, `['alerts']`, `['dashboard']` |
| `DELETE /api/assignments/:id` | `assignmentsService.remove(id)` | `useDeleteAssignmentMutation()` | `['assignments']`, `['grades']`, `['dashboard']` |
| `GET /api/assignments/:id/submissions` | `assignmentsService.listSubmissions(id)` | `useAssignmentSubmissionsQuery(id)` | - |
| `POST /api/assignments/:id/submission` | `assignmentsService.submit(id, formData)` | `useSubmitAssignmentMutation()` | `['assignments']`, `['dashboard']` |
| `PUT /api/assignments/:id/scores` | `assignmentsService.grade(id, dto)` | `useGradeSubmissionsMutation()` | `['assignments']`, `['grades']`, `['alerts']`, `['dashboard']` |
| `GET /api/submissions/:id/file` | `assignmentsService.downloadFile(id)` | `useDownloadAction()` | - |
| `GET /api/grades` | `gradesService.list(params)` | `useGradesQuery(params)` | - |
| `PUT /api/grades/classes/:classId` | `gradesService.saveClassScores(classId, dto)` | `useSaveClassGradesMutation()` | `['grades']`, `['students', 'detail']`, `['alerts']`, `['dashboard']` |
| `GET /api/grades/classes/:classId/components` | `gradesService.listComponents(classId)` | `useGradeComponentsQuery(classId)` | - |
| `PUT /api/grades/classes/:classId/components` | `gradesService.saveComponents(classId, dto)` | `useSaveComponentsMutation()` | `['grades']`, `['assignments']`, `['alerts']`, `['dashboard']` |
| `GET /api/grades/enrollments/:id/history` | `gradesService.history(enrollmentId)` | `useGradeHistoryQuery(enrollmentId)` | - |
| `GET /api/imports/template/:kind/:classId` | `gradesService.downloadTemplate(kind, classId)` | `useDownloadAction()` | - |
| `POST /api/imports/:kind/:classId` | `gradesService.previewImport(kind, classId, file)` | `usePreviewClassImportMutation()` | - |
| `POST /api/imports/:importId/commit` | `gradesService.commitImport(importId)` | `useCommitClassImportMutation()` | `['grades']`, `['attendance']`, `['alerts']`, `['dashboard']` |
| `GET /api/imports/:importId/report` | `gradesService.downloadImportReport(id, fmt)` | `useDownloadAction()` | - |

### E. Dashboard, Alerts, Notifications, Reports, Automation, Logs & Settings
| Endpoint Flask | Service Function | Hook React | Invalidasi Cache Saat Sukses |
|---|---|---|---|
| `GET /api/dashboard` | `dashboardService.getOverview()` | `useDashboardQuery()` | - |
| `GET /api/alerts` | `alertsService.list(params)` | `useAlertsQuery(params)` | - |
| `GET /api/alerts/:id` | `alertsService.detail(id)` | `useAlertDetailQuery(id)` | - |
| `POST /api/alerts/:id/acknowledge` | `alertsService.acknowledge(id)` | `useAcknowledgeAlertMutation()` | `['alerts']`, `['dashboard']` |
| `POST /api/alerts/:id/resolve` | `alertsService.resolve(id, dto)` | `useResolveAlertMutation()` | `['alerts']`, `['dashboard']` |
| `GET /api/notifications` | `notificationsService.list(params)` | `useNotificationsQuery(params)` | - |
| `GET /api/notifications/poll` | `notificationsService.poll(after)` | `useNotificationPoller()` | Memicu refresh `['notifications']` bila ada item baru |
| `PUT /api/notifications/:id` | `notificationsService.mark(id, read)` | `useMarkNotificationMutation()` | `['notifications']` |
| `DELETE /api/notifications/:id` | `notificationsService.remove(id)` | `useDeleteNotificationMutation()` | `['notifications']` |
| `POST /api/notifications/bulk` | `notificationsService.bulk(dto)` | `useBulkNotificationsMutation()` | `['notifications']` |
| `GET /api/notifications/deliveries` | `notificationsService.deliveries(params)` | `useEmailDeliveriesQuery(params)` | - |
| `GET /api/notifications/deliveries/:id` | `notificationsService.deliveryDetail(id)` | `useEmailDeliveryDetailQuery(id)` | - |
| `POST /api/notifications/deliveries/:id/retry` | `notificationsService.retryDelivery(id)` | `useRetryEmailMutation()` | `['notifications', 'deliveries']`, `['dashboard']` |
| `GET /api/reports/:kind` | `reportsService.download(kind, format, classId)` | `useDownloadAction()` | `['logs']` |
| `GET /api/reports/daily` | `reportsService.listDaily()` | `useDailyReportsQuery()` | - |
| `GET /api/reports/daily/:name` | `reportsService.downloadDaily(name)` | `useDownloadAction()` | - |
| `GET /api/automation` | `automationService.overview()` | `useAutomationOverviewQuery()` | - |
| `PUT /api/automation/jobs/:id` | `automationService.updateJob(id, dto)` | `useUpdateJobMutation()` | `['automation']`, `['dashboard']` |
| `POST /api/automation/jobs/:id/run` | `automationService.runJob(id)` | `useRunJobMutation()` | `['automation', 'runs']`, re-poll 5s |
| `GET /api/automation/runs` | `automationService.runs(params)` | `useAutomationRunsQuery(params)` | - |
| `GET /api/automation/files` | `automationService.files(params)` | `useAutomationFilesQuery(params)` | - |
| `POST /api/automation/files` | `automationService.uploadInboxFile(file)` | `useUploadInboxFileMutation()` | `['automation', 'files']`, re-poll 5s/12s |
| `GET /api/logs` | `systemService.logs(params)` | `useActivityLogsQuery(params)` | - |
| `GET /api/settings` | `systemService.getSettings()` | `useSettingsQuery()` | - |
| `PUT /api/settings` | `systemService.updateSettings(dto)` | `useUpdateSettingsMutation()` | `['settings']`, `['alerts']`, `['dashboard']` |
| `PUT /api/settings/grade-scales` | `systemService.updateScales(dto)` | `useUpdateGradeScalesMutation()` | `['settings']`, `['grades']`, `['dashboard']` |
