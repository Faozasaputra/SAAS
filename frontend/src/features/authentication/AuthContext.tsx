import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from 'react';
import { createPermissionChecker } from '@/hooks/usePermission';
import { setUnauthorizedListener } from '@/services/apiClient';
import { authService, type ChangePasswordPayload, type LoginPayload } from '@/services/authService';
import { ApiError } from '@/services/errorHandler';
import { queryKeys } from '@/services/queryKeys';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { useToastStore } from '@/stores/toastStore';
import type { CurrentUser, ThemeMode, UserPreferences } from '@/types/domain';
import type { Permission, UserRole } from '@/types/rbac';

export interface AuthContextValue {
  user: CurrentUser | null;
  role: UserRole | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  sessionError: ApiError | null;
  can: (permission: Permission) => boolean;
  permissions: ReadonlySet<Permission>;
  login: (payload: LoginPayload) => Promise<CurrentUser>;
  isLoggingIn: boolean;
  logout: () => Promise<void>;
  isLoggingOut: boolean;
  changePassword: (payload: ChangePasswordPayload) => Promise<void>;
  isChangingPassword: boolean;
  persistPreferences: (partial: Partial<UserPreferences>) => Promise<void>;
  persistTheme: (theme: ThemeMode) => void;
  refetchSession: () => Promise<unknown>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const hydrateFromServer = usePreferencesStore((s) => s.hydrateFromServer);
  const setLocalPreferences = usePreferencesStore((s) => s.setLocalPreferences);
  const pushToast = useToastStore((s) => s.pushToast);

  const sessionQuery = useQuery<CurrentUser, ApiError>({
    queryKey: queryKeys.auth.me(),
    queryFn: authService.getCurrentUser,
    staleTime: 60_000,
    retry: false,
  });

  const user = sessionQuery.data ?? null;

  // Sinkronkan preferensi tampilan & atribut data-role ke elemen <html> saat sesi aktif.
  useEffect(() => {
    if (user) {
      hydrateFromServer(user.preferences);
      if (typeof document !== 'undefined') {
        document.documentElement.dataset.role = user.role;
      }
    } else if (typeof document !== 'undefined') {
      delete document.documentElement.dataset.role;
    }
  }, [user, hydrateFromServer]);

  // Bila endpoint terproteksi mengembalikan HTTP 401 di tengah sesi, bersihkan user dari cache.
  useEffect(() => {
    setUnauthorizedListener(() => {
      queryClient.setQueryData(queryKeys.auth.me(), null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.auth.me() });
    });
    return () => setUnauthorizedListener(null);
  }, [queryClient]);

  const loginMutation = useMutation({
    mutationFn: authService.login,
    onSuccess: (loggedInUser) => {
      queryClient.setQueryData(queryKeys.auth.me(), loggedInUser);
      hydrateFromServer(loggedInUser.preferences);
    },
  });

  const logoutMutation = useMutation({
    mutationFn: authService.logout,
    onSettled: () => {
      // Bersihkan seluruh cache query agar data pengguna sebelumnya tidak pernah tersisa di memori.
      queryClient.clear();
      queryClient.setQueryData(queryKeys.auth.me(), null);
      if (typeof document !== 'undefined') {
        delete document.documentElement.dataset.role;
      }
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: authService.changePassword,
    onSuccess: async () => {
      queryClient.setQueryData<CurrentUser | null>(queryKeys.auth.me(), (prev) =>
        prev ? { ...prev, must_change_password: false } : prev,
      );
      await queryClient.invalidateQueries({ queryKey: queryKeys.auth.me() });
    },
  });

  const preferencesMutation = useMutation({
    mutationFn: authService.updatePreferences,
    onSuccess: (savedPrefs) => {
      hydrateFromServer(savedPrefs);
      queryClient.setQueryData<CurrentUser | null>(queryKeys.auth.me(), (prev) =>
        prev ? { ...prev, preferences: savedPrefs } : prev,
      );
    },
  });

  const persistPreferences = useCallback(
    async (partial: Partial<UserPreferences>) => {
      setLocalPreferences(partial);
      if (user) {
        await preferencesMutation.mutateAsync(partial);
      }
    },
    [setLocalPreferences, user, preferencesMutation],
  );

  const persistTheme = useCallback(
    (theme: ThemeMode) => {
      setLocalPreferences({ theme });
      if (user) {
        preferencesMutation.mutate(
          { theme },
          {
            onError: () => {
              // Tema lokal tetap berlaku walaupun koneksi gagal sementara.
            },
          },
        );
      }
    },
    [setLocalPreferences, user, preferencesMutation],
  );

  const handleLogout = useCallback(async () => {
    try {
      await logoutMutation.mutateAsync();
      pushToast({ title: 'Anda telah keluar dari sesi.', variant: 'default' });
    } catch {
      queryClient.clear();
    }
  }, [logoutMutation, pushToast, queryClient]);

  const handlePasswordChange = useCallback(
    async (payload: ChangePasswordPayload) => {
      await changePasswordMutation.mutateAsync(payload);
    },
    [changePasswordMutation],
  );

  const permissionChecker = useMemo(() => createPermissionChecker(user), [user]);

  const sessionError =
    sessionQuery.error && !sessionQuery.error.isUnauthorized ? sessionQuery.error : null;

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      role: permissionChecker.role,
      isLoading: sessionQuery.isPending,
      isAuthenticated: Boolean(user),
      sessionError,
      can: permissionChecker.can,
      permissions: permissionChecker.permissions,
      login: loginMutation.mutateAsync,
      isLoggingIn: loginMutation.isPending,
      logout: handleLogout,
      isLoggingOut: logoutMutation.isPending,
      changePassword: handlePasswordChange,
      isChangingPassword: changePasswordMutation.isPending,
      persistPreferences,
      persistTheme,
      refetchSession: sessionQuery.refetch,
    }),
    [
      user,
      permissionChecker,
      sessionQuery.isPending,
      sessionQuery.refetch,
      sessionError,
      loginMutation.mutateAsync,
      loginMutation.isPending,
      handleLogout,
      logoutMutation.isPending,
      handlePasswordChange,
      changePasswordMutation.isPending,
      persistPreferences,
      persistTheme,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus dipanggil di dalam <AuthProvider>.');
  }
  return ctx;
}
