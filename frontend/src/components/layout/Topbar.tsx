import { LogOut, Menu, Search, UserCog } from 'lucide-react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar } from '@/components/ui/Avatar';
import { DropdownMenu } from '@/components/ui/Dropdown';
import { useUiStore } from '@/stores/uiStore';
import type { CurrentUser, ThemeMode } from '@/types/domain';
import { ROLE_LABELS } from '@/types/rbac';
import { Breadcrumb } from './Breadcrumb';
import { ThemeToggle } from './ThemeToggle';

export interface TopbarProps {
  user: CurrentUser;
  onLogout: () => void;
  onPersistTheme?: (theme: ThemeMode) => void;
  searchSlot?: ReactNode;
  notificationSlot?: ReactNode;
}

export function Topbar({
  user,
  onLogout,
  onPersistTheme,
  searchSlot,
  notificationSlot,
}: TopbarProps) {
  const navigate = useNavigate();
  const setMobileDrawerOpen = useUiStore((s) => s.setMobileDrawerOpen);
  const setGlobalSearchOpen = useUiStore((s) => s.setGlobalSearchOpen);

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center border-b border-line bg-surface/90 px-4 backdrop-blur-md sm:px-6 lg:px-10 short-landscape:h-12">
      <div className="mx-auto flex w-full max-w-[1380px] items-center gap-3">
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          aria-label="Buka menu"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-ink-muted transition hover:bg-sunken hover:text-ink lg:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <Breadcrumb />

        <div className="ml-auto flex items-center gap-2">
          {searchSlot ?? (
            <button
              type="button"
              onClick={() => setGlobalSearchOpen(true)}
              aria-label="Pencarian cepat"
              className="inline-flex min-h-9 items-center gap-2.5 rounded-lg border border-line bg-sunken/80 px-3 py-1.5 text-xs font-medium text-ink-muted transition hover:border-line-strong hover:bg-surface hover:text-ink"
            >
              <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">Cari kelas, mata kuliah...</span>
              <kbd className="hidden rounded border border-line-strong bg-surface px-1.5 py-0.5 font-mono text-[11px] font-medium text-ink-muted md:inline">
                Ctrl K
              </kbd>
            </button>
          )}

          <ThemeToggle onPersistTheme={onPersistTheme} />

          {notificationSlot}

          <div className="mx-0.5 hidden h-5 w-px bg-line sm:block" aria-hidden="true" />

          <DropdownMenu
            align="right"
            trigger={({ open, toggle }) => (
              <button
                type="button"
                onClick={toggle}
                aria-expanded={open}
                aria-label={`Menu akun ${user.full_name}`}
                className="flex min-h-10 items-center gap-2.5 rounded-lg p-1 text-left transition hover:bg-sunken sm:pr-2.5"
              >
                <Avatar name={user.full_name} photo={user.photo} size="md" />
                <div className="hidden min-w-0 leading-tight sm:block">
                  <strong className="block max-w-[150px] truncate text-xs font-semibold text-ink">
                    {user.full_name}
                  </strong>
                  <span className="block text-xs text-ink-muted">
                    {ROLE_LABELS[user.role]}
                  </span>
                </div>
              </button>
            )}
            items={[
              {
                key: 'profile',
                label: 'Profil dan tampilan',
                icon: <UserCog className="h-4 w-4" />,
                onSelect: () => navigate('/profil'),
              },
              {
                key: 'logout',
                label: 'Keluar',
                icon: <LogOut className="h-4 w-4" />,
                danger: true,
                onSelect: onLogout,
              },
            ]}
          />
        </div>
      </div>
    </header>
  );
}
