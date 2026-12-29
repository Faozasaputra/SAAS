export const queryKeys = {
  auth: {
    all: ['auth'] as const,
    me: () => ['auth', 'me'] as const,
  },
  dashboard: {
    all: ['dashboard'] as const,
    overview: () => ['dashboard', 'overview'] as const,
  },
  users: {
    all: ['users'] as const,
    list: (params?: object) => ['users', 'list', params ?? {}] as const,
  },
  students: {
    all: ['students'] as const,
    list: (params?: object) => ['students', 'list', params ?? {}] as const,
    programs: () => ['students', 'programs'] as const,
    detail: (id: number) => ['students', 'detail', id] as const,
  },
  lecturers: {
    all: ['lecturers'] as const,
    list: (params?: object) => ['lecturers', 'list', params ?? {}] as const,
    detail: (id: number) => ['lecturers', 'detail', id] as const,
  },
  courses: {
    all: ['courses'] as const,
    list: (params?: object) => ['courses', 'list', params ?? {}] as const,
  },
  semesters: {
    all: ['semesters'] as const,
    list: (params?: object) => ['semesters', 'list', params ?? {}] as const,
  },
  classes: {
    all: ['classes'] as const,
    list: (params?: object) => ['classes', 'list', params ?? {}] as const,
    detail: (id: number) => ['classes', 'detail', id] as const,
  },
  enrollments: {
    all: ['enrollments'] as const,
    list: (params?: object) => ['enrollments', 'list', params ?? {}] as const,
    candidates: (params?: object) => ['enrollments', 'candidates', params ?? {}] as const,
  },
  attendance: {
    all: ['attendance'] as const,
    recap: (params?: object) => ['attendance', 'recap', params ?? {}] as const,
    meetings: (classId: number) => ['attendance', 'meetings', classId] as const,
    sheet: (meetingId: number) => ['attendance', 'sheet', meetingId] as const,
  },
  assignments: {
    all: ['assignments'] as const,
    list: (params?: object) => ['assignments', 'list', params ?? {}] as const,
    detail: (id: number) => ['assignments', 'detail', id] as const,
    submissions: (id: number) => ['assignments', 'submissions', id] as const,
  },
  grades: {
    all: ['grades'] as const,
    list: (params?: object) => ['grades', 'list', params ?? {}] as const,
    components: (classId: number) => ['grades', 'components', classId] as const,
    history: (enrollmentId: number) => ['grades', 'history', enrollmentId] as const,
  },
  alerts: {
    all: ['alerts'] as const,
    list: (params?: object) => ['alerts', 'list', params ?? {}] as const,
    detail: (id: number) => ['alerts', 'detail', id] as const,
  },
  notifications: {
    all: ['notifications'] as const,
    list: (params?: object) => ['notifications', 'list', params ?? {}] as const,
    poll: (after: number) => ['notifications', 'poll', after] as const,
    deliveries: (params?: object) => ['notifications', 'deliveries', params ?? {}] as const,
    delivery: (id: number) => ['notifications', 'delivery', id] as const,
  },
  reports: {
    all: ['reports'] as const,
    daily: () => ['reports', 'daily'] as const,
  },
  automation: {
    all: ['automation'] as const,
    overview: () => ['automation', 'overview'] as const,
    runs: (params?: object) => ['automation', 'runs', params ?? {}] as const,
    files: (params?: object) => ['automation', 'files', params ?? {}] as const,
  },
  logs: {
    all: ['logs'] as const,
    list: (params?: object) => ['logs', 'list', params ?? {}] as const,
  },
  settings: {
    all: ['settings'] as const,
  },
} as const;
