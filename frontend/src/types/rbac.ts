/**
 * Sumber tunggal kontrak RBAC di sisi frontend,
 * disinkronkan 1:1 dengan application/permissions.py.
 */
export type UserRole = 'admin' | 'dosen' | 'mahasiswa';

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrator',
  dosen: 'Dosen',
  mahasiswa: 'Mahasiswa',
};

export type Permission =
  | 'dashboard.read'
  | 'users.manage'
  | 'students.read'
  | 'students.list'
  | 'students.write'
  | 'students.import'
  | 'students.export'
  | 'lecturers.read'
  | 'lecturers.write'
  | 'courses.read'
  | 'courses.write'
  | 'classes.read'
  | 'classes.write'
  | 'enrollments.read'
  | 'enrollments.write'
  | 'grades.read'
  | 'grades.write'
  | 'assignments.read'
  | 'assignments.write'
  | 'submissions.write'
  | 'attendance.read'
  | 'attendance.write'
  | 'alerts.read'
  | 'alerts.manage'
  | 'notifications.read'
  | 'notifications.manage'
  | 'profile.manage'
  | 'photos.read'
  | 'reports.read'
  | 'reports.all'
  | 'automation.manage'
  | 'logs.read'
  | 'settings.manage';

export const ALL_PERMISSIONS: readonly Permission[] = [
  'dashboard.read',
  'users.manage',
  'students.read',
  'students.list',
  'students.write',
  'students.import',
  'students.export',
  'lecturers.read',
  'lecturers.write',
  'courses.read',
  'courses.write',
  'classes.read',
  'classes.write',
  'enrollments.read',
  'enrollments.write',
  'grades.read',
  'grades.write',
  'assignments.read',
  'assignments.write',
  'submissions.write',
  'attendance.read',
  'attendance.write',
  'alerts.read',
  'alerts.manage',
  'notifications.read',
  'notifications.manage',
  'profile.manage',
  'photos.read',
  'reports.read',
  'reports.all',
  'automation.manage',
  'logs.read',
  'settings.manage',
];
