import type { Permission, UserRole } from './rbac';

export type ThemeMode = 'sistem' | 'terang' | 'gelap';
export type MotionMode = 'aktif' | 'minimal' | 'nonaktif';
export type StudentStatus = 'aktif' | 'cuti' | 'lulus' | 'nonaktif';
export type LecturerStatus = 'aktif' | 'nonaktif';
export type MeetingStatus = 'terjadwal' | 'berlangsung' | 'batal';
export type AttendanceStatus = 'hadir' | 'izin' | 'sakit' | 'alpa';
export type AttendanceZone = 'aman' | 'mendekati' | 'kurang' | null;
export type AttendanceRisk = 'critical' | 'warning' | null;
export type ComponentKind = 'tugas' | 'uts' | 'uas' | 'lainnya';
export type AssignmentKind = 'tugas' | 'kuis' | 'praktikum' | 'proyek' | 'presentasi';
export type AssignmentStatus = 'draf' | 'aktif' | 'ditutup';
export type GradeSource = 'manual' | 'tugas' | 'berkas' | 'komposisi';
export type AlertPriority = 'critical' | 'warning' | 'information' | 'recovery';
export type AlertStatus = 'active' | 'acknowledged' | 'resolved';
export type NotificationCategory = 'kehadiran' | 'nilai' | 'tugas' | 'sistem';
export type DeliveryStatus = 'pending' | 'sent' | 'failed' | 'retrying';
export type AutomationRunStatus = 'queued' | 'running' | 'success' | 'failed';
export type AutomationTrigger = 'schedule' | 'manual' | 'retry' | 'catchup';
export type ImportKind = 'mahasiswa' | 'nilai' | 'presensi';
export type ImportStatus = 'validated' | 'committed' | 'rejected';
export type LogCategory = 'login' | 'crud' | 'import' | 'export' | 'automation' | 'error';
export type ReportKind = 'mahasiswa' | 'dosen' | 'nilai' | 'presensi' | 'alert' | 'otomatisasi';
export type ExportFormat = 'pdf' | 'xlsx';

export interface UserPreferences {
  theme: ThemeMode;
  motion: MotionMode;
  sound: boolean;
  browser: boolean;
}

export interface StudentAcademicIdentity {
  name: string;
  nim: string;
  entry_year: number;
  program: string;
  status: StudentStatus;
  email: string | null;
  semester: number | null;
}

export interface LecturerAcademicIdentity {
  name: string;
  nidn: string;
  program: string;
  email: string | null;
}

export type AcademicIdentity = StudentAcademicIdentity | LecturerAcademicIdentity | null;

export interface User {
  id: number;
  username: string;
  full_name: string;
  email: string | null;
  role: UserRole;
  is_enabled: boolean;
  must_change_password: boolean;
  photo: string | null;
  last_login_at: string | null;
}

export interface CurrentUser extends User {
  permissions: Permission[];
  preferences: UserPreferences;
  identity: AcademicIdentity;
  institution?: string;
  app_name?: string;
}

export interface TemporaryAccountCredentials {
  username: string;
  temporary_password: string;
}

export interface Student {
  id: number;
  nim: string;
  name: string;
  email: string | null;
  phone: string | null;
  program: string;
  entry_year: number;
  status: StudentStatus;
  has_account: boolean;
  photo: string | null;
}

export interface StudentClassRecord extends GradeRow {
  percent: number | null;
  risk: AttendanceRisk;
  zone: AttendanceZone;
  held: number;
  present: number;
}

export interface StudentDetail extends Student {
  classes: StudentClassRecord[];
}

export interface Lecturer {
  id: number;
  nidn: string;
  name: string;
  email: string | null;
  phone: string | null;
  program: string;
  status: LecturerStatus;
  has_account: boolean;
  photo: string | null;
}

export interface LecturerDetail extends Lecturer {
  classes: AcademicClass[];
}

export interface Course {
  id: number;
  code: string;
  name: string;
  credits: number;
  is_active: boolean;
  lecturers: string[];
}

export interface Semester {
  id: number;
  code: string;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
}

export interface AcademicClass {
  id: number;
  code: string;
  label: string;
  course_id: number;
  course_code: string;
  course_name: string;
  credits: number;
  semester_id: number;
  semester_name: string;
  semester_active: boolean;
  lecturer_id: number;
  lecturer_name: string;
  room: string | null;
  schedule: string | null;
  capacity: number;
  members: number;
}

export interface EnrollmentMember {
  id: number;
  class_id: number;
  class_label: string;
  student_id: number;
  nim: string;
  name: string;
  entry_year: number;
  photo: string | null;
  program: string;
  status: StudentStatus;
}

export interface Meeting {
  id: number;
  class_id: number;
  number: number;
  date: string;
  topic: string | null;
  description: string | null;
  status: MeetingStatus;
}

export interface MeetingAttendanceItem {
  enrollment_id: number;
  student_id: number;
  nim: string;
  name: string;
  entry_year: number;
  photo: string | null;
  status: AttendanceStatus | null;
  note: string | null;
  arrived_at: string | null;
}

export interface MeetingAttendanceSheet extends Meeting {
  class_label: string;
  items: MeetingAttendanceItem[];
}

export interface GradeComponent {
  id: number;
  name: string;
  kind: ComponentKind;
  weight: number;
  from_assignments: boolean;
  planned: number;
}

export interface GradeRow {
  enrollment_id: number;
  student_id: number;
  nim: string;
  name: string;
  photo: string | null;
  class_id: number;
  class_label: string;
  semester_name: string;
  credits: number;
  scores: Record<string, number | null>;
  assessed: number;
  missing: string[];
  final_score: number | null;
  letter: string | null;
  is_passed: boolean | null;
}

export interface GradeHistoryItem {
  item: string;
  old: number | null;
  new: number | null;
  source: GradeSource;
  by: string;
  at: string | null;
}

export interface PresenceRow {
  enrollment_id: number;
  student_id: number;
  class_id: number;
  nim: string;
  name: string;
  entry_year: number;
  photo: string | null;
  class_label: string;
  class_short: string;
  held: number;
  present: number;
  izin: number;
  sakit: number;
  alpa: number;
  percent: number | null;
  risk: AttendanceRisk;
  zone: AttendanceZone;
}

export interface Submission {
  id: number;
  answer: string | null;
  link: string | null;
  file_name: string | null;
  submitted_at: string | null;
  late: boolean;
  score: number | null;
  feedback: string | null;
  graded_at: string | null;
}

export interface AssignmentBase {
  id: number;
  title: string;
  description: string | null;
  kind: AssignmentKind;
  status: AssignmentStatus;
  weight: number;
  component_id: number | null;
  component_name: string | null;
  due_at: string;
  allow_late: boolean;
  published_at: string | null;
  meeting_id: number;
  meeting_number: number;
  class_id: number;
  class_label: string;
}

export interface Assignment extends AssignmentBase {
  submission?: Submission | null;
  members?: number;
  submitted?: number;
  graded?: number;
  waiting?: number;
}

export interface AssignmentSubmissionMember {
  enrollment_id: number;
  nim: string;
  name: string;
  entry_year: number;
  photo: string | null;
  submission: Submission | null;
}

export interface ImportRowError {
  row: number;
  nim?: string;
  fields: Record<string, string>;
}

export interface ImportedFile {
  id: number;
  kind: ImportKind;
  source: 'web' | 'folder';
  filename: string;
  status: ImportStatus;
  total_rows: number;
  valid_rows: number;
  errors: ImportRowError[];
  class_id: number | null;
  class_label: string | null;
  report: string | null;
  created_at: string | null;
  user: string | null;
}

export interface StudentImportCheckResult {
  id: number;
  filename: string;
  status: ImportStatus;
  total_rows: number;
  valid_rows: number;
  errors: ImportRowError[];
  preview: Array<Record<string, unknown>>;
}

export interface AlertItem {
  id: number;
  rule: string;
  priority: AlertPriority;
  status: AlertStatus;
  title: string;
  message: string;
  class_id: number | null;
  class_label: string | null;
  occurrences: number;
  created_at: string;
  last_seen_at: string;
  acknowledged_by: string | null;
  acknowledged_at: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  resolution_note: string | null;
}

export interface NotificationItem {
  id: number;
  priority: AlertPriority;
  title: string;
  body: string;
  link: string | null;
  category: NotificationCategory;
  source: string | null;
  created_at: string;
  read_at: string | null;
}

export interface NotificationCounts {
  all: number;
  unread: number;
  read: number;
}

export interface NotificationPollResult {
  unread: number;
  items: NotificationItem[];
  interval: number;
  alarm_priority: 'critical' | 'warning' | 'information';
}

export interface EmailDelivery {
  id: number;
  recipient: string;
  title: string;
  status: DeliveryStatus;
  attempts: number;
  created_at: string;
  sent_at: string | null;
  next_attempt_at: string | null;
  last_error: string | null;
}

export interface EmailDeliveryDetail extends EmailDelivery {
  body: string;
  logs: Array<{
    attempt: number;
    status: string;
    error: string | null;
    at: string | null;
  }>;
}

export interface WorkerStatus {
  online: boolean;
  last_beat_at: string | null;
  host: string | null;
  started_at: string | null;
}

export interface AutomationJob {
  id: number;
  code: string;
  name: string;
  description: string;
  schedule_type: 'daily' | 'interval';
  run_time: string | null;
  interval_minutes: number | null;
  is_enabled: boolean;
  max_retries: number;
  retry_delay_seconds: number;
  next_run_at: string | null;
}

export interface AutomationRun {
  id: number;
  job_id: number;
  job_name: string;
  trigger: AutomationTrigger;
  attempt: number;
  status: AutomationRunStatus;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  duration_ms: number | null;
  summary: string | null;
  error: string | null;
  requested_by: string | null;
}

export interface ActivityLog {
  id: number;
  created_at: string;
  actor: string;
  category: LogCategory;
  action: string;
  description: string;
  ip_address: string | null;
}

export interface SystemSettingItem {
  key: string;
  group: 'aplikasi' | 'nilai' | 'presensi' | 'notifikasi' | 'sistem';
  label: string;
  value: string;
  type: 'str' | 'int' | 'dec' | 'bool' | 'choice';
  options: string[];
}

export interface GradeScaleItem {
  letter: string;
  min_score: number;
  is_passing: boolean;
}

export interface DailyReportFile {
  name: string;
  size: number;
}

/* --- Dashboard Payload per Peran (services/dashboard.py) --- */

export interface DashboardClassAttendance {
  id: number;
  label: string;
  short: string;
  risk: number;
  held: number;
  present: number;
  percent: number | null;
  zone: AttendanceZone;
}

export interface DashboardScheduleMeeting {
  id: number;
  class_id: number;
  class_label: string;
  number: number;
  date: string;
  topic: string | null;
  schedule: string | null;
  room: string | null;
}

export interface DashboardCommon {
  semester: string | null;
  threshold: number;
  attendance: {
    average: number | null;
    at_risk: number;
    classes: DashboardClassAttendance[];
    trend: Array<{ meeting: number; percent: number | null }>;
  };
  grades: {
    total: number;
    passed: number;
    average: number | null;
    letters: Array<{ letter: string; count: number }>;
    classes: Array<{ id: number; label: string; short: string; average: number; total: number }>;
  };
  alerts: {
    counts: { critical: number; warning: number; information: number };
    latest: Array<{
      id: number;
      title: string;
      message: string;
      priority: AlertPriority;
      status: AlertStatus;
      at: string;
    }>;
  };
}

export interface AdminDashboardData extends DashboardCommon {
  role: 'admin';
  counts: { classes: number; students: number; lecturers: number; courses: number };
  email: Partial<Record<DeliveryStatus, number>>;
  automation: {
    worker: WorkerStatus;
    today: Partial<Record<AutomationRunStatus, number>>;
    jobs: Array<{
      name: string;
      enabled: boolean;
      status: AutomationRunStatus | null;
      last: string | null;
      next: string | null;
    }>;
  };
  activities: Array<{ at: string; actor: string; text: string; category: LogCategory }>;
}

export interface LecturerDashboardData extends DashboardCommon {
  role: 'dosen';
  counts: { classes: number; students: number; courses: number; review: number; unfinished: number };
  review: Array<{ id: number; title: string; class_label: string; waiting: number; due_at: string }>;
  unfinished: DashboardScheduleMeeting[];
  schedule: DashboardScheduleMeeting[];
}

export interface StudentDashboardData extends DashboardCommon {
  role: 'mahasiswa';
  counts: { classes: number; courses: number; open: number; submitted: number; assignments: number };
  courses: Array<{
    id: number;
    label: string;
    schedule: string | null;
    room: string | null;
    lecturer: string;
    final_score: number | null;
    letter: string | null;
    is_passed: boolean | null;
    assessed: number;
    missing: string[];
    percent: number | null;
    zone: AttendanceZone;
    held: number;
    present: number;
  }>;
  assignments: Array<{ id: number; title: string; class_label: string; due_at: string; late: boolean }>;
  schedule: DashboardScheduleMeeting[];
}

export type DashboardData = AdminDashboardData | LecturerDashboardData | StudentDashboardData;
