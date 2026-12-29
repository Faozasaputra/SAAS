import { useMemo } from 'react';
import type { CurrentUser } from '@/types/domain';
import type { Permission, UserRole } from '@/types/rbac';

export function createPermissionChecker(user: CurrentUser | null | undefined) {
  const permissionSet = new Set<Permission>(user?.permissions ?? []);
  return {
    role: (user?.role ?? null) as UserRole | null,
    isAdmin: user?.role === 'admin',
    isLecturer: user?.role === 'dosen',
    isStudent: user?.role === 'mahasiswa',
    permissions: permissionSet,
    can: (permission: Permission): boolean => Boolean(user && permissionSet.has(permission)),
    canAny: (permissions: readonly Permission[]): boolean =>
      Boolean(user && permissions.some((permission) => permissionSet.has(permission))),
  };
}

export function usePermission(user: CurrentUser | null | undefined) {
  return useMemo(() => createPermissionChecker(user), [user]);
}
