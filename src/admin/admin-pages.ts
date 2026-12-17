export const ALL_ADMIN_PAGES = [
  'dashboard',
  'teachers',
  'students',
  'modules',
  'videos',
  'payments',
  'exams',
  'results',
  'announcements',
  'classes',
  'attendance',
  'qr-scan',
  'profile',
] as const;

export type AdminPageKey = (typeof ALL_ADMIN_PAGES)[number];
