import { QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { useEffect, useState } from 'react';
import { ToastViewport } from '@/components/ui/Toast';
import { AuthProvider } from '@/features/authentication/AuthContext';
import { AppRouter } from '@/routes/AppRouter';
import { createAppQueryClient } from '@/services/queryClient';
import { applyPreferencesToDom, usePreferencesStore } from '@/stores/preferencesStore';

function PreferencesDomObserver() {
  const theme = usePreferencesStore((s) => s.theme);
  const motion = usePreferencesStore((s) => s.motion);
  const refreshSystemTheme = usePreferencesStore((s) => s.refreshSystemTheme);

  useEffect(() => {
    applyPreferencesToDom(theme, motion);
  }, [theme, motion]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => refreshSystemTheme();
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [refreshSystemTheme]);

  return null;
}

export function App() {
  const [queryClient] = useState(() => createAppQueryClient());
  const motionMode = usePreferencesStore((s) => s.motion);

  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion={motionMode === 'nonaktif' ? 'always' : 'user'}>
        <AuthProvider>
          <PreferencesDomObserver />
          <AppRouter />
          <ToastViewport />
        </AuthProvider>
      </MotionConfig>
    </QueryClientProvider>
  );
}

export default App;
