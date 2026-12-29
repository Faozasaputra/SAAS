import { Moon, Sun } from 'lucide-react';
import { usePreferencesStore } from '@/stores/preferencesStore';
import type { ThemeMode } from '@/types/domain';
import { cn } from '@/utils/cn';

export interface ThemeToggleProps {
  onPersistTheme?: (nextTheme: ThemeMode) => void;
  className?: string;
}

export function ThemeToggle({ onPersistTheme, className }: ThemeToggleProps) {
  const isDark = usePreferencesStore((s) => s.isDark);
  const setLocalPreferences = usePreferencesStore((s) => s.setLocalPreferences);

  const handleToggle = () => {
    const nextTheme: ThemeMode = isDark ? 'terang' : 'gelap';
    setLocalPreferences({ theme: nextTheme });
    onPersistTheme?.(nextTheme);
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={isDark ? 'Pakai mode terang' : 'Pakai mode gelap'}
      className={cn(
        'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-ink-muted transition hover:bg-sunken hover:text-ink',
        className,
      )}
    >
      {isDark ? <Sun className="h-5 w-5" aria-hidden="true" /> : <Moon className="h-5 w-5" aria-hidden="true" />}
    </button>
  );
}
