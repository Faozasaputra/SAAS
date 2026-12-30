import { LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { Drawer } from '@/components/ui/Drawer';
import { Tooltip } from '@/components/ui/Tooltip';
import { buildMenuGroups } from '@/routes/menuConfig';
import { useUiStore } from '@/stores/uiStore';
import type { Permission } from '@/types/rbac';
import { cn } from '@/utils/cn';

export interface SidebarProps {
  permissions: ReadonlySet<Permission>;
  institutionName?: string;
  onLogout?: () => void;
}

function isRouteActive(pathname: string, targetUrl: string): boolean {
  if (targetUrl === '/') return pathname === '/';
  return pathname === targetUrl || pathname.startsWith(`${targetUrl}/`);
}

function SidebarContent({
  permissions,
  institutionName = 'Sistem Akademik',
  collapsed,
  railOnMedium = false,
  onNavigate,
  onLogout,
  showCollapseButton = false,
}: {
  permissions: ReadonlySet<Permission>;
  institutionName?: string;
  collapsed: boolean;
  railOnMedium?: boolean;
  onNavigate?: () => void;
  onLogout?: () => void;
  showCollapseButton?: boolean;
}) {
  const location = useLocation();
  const toggleSidebarCollapsed = useUiStore((s) => s.toggleSidebarCollapsed);
  const menuGroups = buildMenuGroups(permissions);

  const [isBelowLg, setIsBelowLg] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(max-width: 1023.98px)').matches;
  });

  useEffect(() => {
    if (!railOnMedium || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mql = window.matchMedia('(max-width: 1023.98px)');
    const onChange = () => setIsBelowLg(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [railOnMedium]);

  const showIconTooltips = collapsed || (railOnMedium && isBelowLg);

  const labelVisibilityClass = collapsed
    ? 'hidden'
    : railOnMedium
      ? 'hidden lg:block'
      : 'block';

  return (
    <div className="sidebar-surface flex h-full flex-col text-sidebar-ink">
      {/* Header Sidebar sejajar presisi dengan tinggi Topbar (64px) */}
      <div
        className={cn(
          'flex h-16 shrink-0 items-center border-b border-sidebar-line px-4 short-landscape:h-12',
          collapsed
            ? 'justify-center'
            : railOnMedium
              ? 'justify-center lg:justify-between lg:gap-3'
              : 'justify-between gap-3',
        )}
      >
        <Link
          to="/"
          onClick={onNavigate}
          className="flex min-w-0 items-center gap-3 text-sidebar-ink no-underline"
        >
          <BrandLogo size="md" />
          {!collapsed && (
            <div className={cn('min-w-0', railOnMedium && 'hidden lg:block')}>
              <strong className="block font-display text-[15px] font-bold leading-tight tracking-tight text-sidebar-ink">
                SAAS
              </strong>
              <span className="block truncate text-xs text-sidebar-muted">{institutionName}</span>
            </div>
          )}
        </Link>

        {showCollapseButton && !collapsed && (
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            aria-label="Ciutkan sidebar"
            className={cn(
              'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sidebar-muted transition hover:bg-sidebar-elevated hover:text-sidebar-ink',
              railOnMedium && 'hidden lg:inline-flex',
            )}
          >
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <nav
        aria-label="Menu utama"
        className={cn(
          'sidebar-scroll flex-1 space-y-5 overflow-y-auto py-4 short-landscape:space-y-3 short-landscape:py-2.5',
          collapsed ? 'px-2' : 'px-3',
        )}
      >
        {Object.entries(menuGroups).map(([groupName, items]) => (
          <div key={groupName} className="space-y-1">
            {!collapsed && (
              <h2
                className={cn(
                  'px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-sidebar-muted',
                  labelVisibilityClass,
                )}
              >
                {groupName}
              </h2>
            )}
            <ul className="space-y-0.5">
              {items.map((item) => {
                const Icon = item.icon;
                const active = isRouteActive(location.pathname, item.url);
                const linkNode = (
                  <Link
                    to={item.url}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    aria-label={collapsed ? item.name : undefined}
                    className={cn(
                      'group relative flex min-h-10 w-full items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150',
                      collapsed
                        ? 'justify-center px-0'
                        : railOnMedium
                          ? 'justify-center px-0 lg:justify-start lg:gap-3 lg:px-3'
                          : 'gap-3',
                      active
                        ? 'bg-sidebar-active font-semibold text-sidebar-active-ink shadow-xs ring-1 ring-sidebar-active-ink/20'
                        : 'text-sidebar-ink hover:bg-sidebar-elevated',
                    )}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-sidebar-active-ink"
                      />
                    )}
                    <Icon
                      className={cn(
                        'h-[18px] w-[18px] shrink-0 transition-colors',
                        active
                          ? 'text-sidebar-active-ink'
                          : 'text-sidebar-muted group-hover:text-sidebar-ink',
                      )}
                      aria-hidden="true"
                    />
                    {!collapsed && (
                      <span className={cn('truncate', labelVisibilityClass)}>{item.name}</span>
                    )}
                  </Link>
                );

                return (
                  <li key={item.url}>
                    {showIconTooltips ? (
                      <Tooltip content={item.name} side="right" className="flex w-full">
                        {linkNode}
                      </Tooltip>
                    ) : (
                      linkNode
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {((showCollapseButton && collapsed) || onLogout) && (
        <div
          className={cn(
            'shrink-0 space-y-2 border-t border-sidebar-line short-landscape:p-2',
            collapsed ? 'p-2' : 'p-3',
          )}
        >
          {showCollapseButton && collapsed && (
            <Tooltip content="Perluas sidebar" side="right" className="flex w-full">
              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                aria-label="Perluas sidebar"
                className="inline-flex h-10 w-full items-center justify-center rounded-lg text-sidebar-muted transition hover:bg-sidebar-elevated hover:text-sidebar-ink"
              >
                <PanelLeftOpen className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
            </Tooltip>
          )}

          {onLogout && (() => {
            const logoutButton = (
              <button
                type="button"
                onClick={() => {
                  onNavigate?.();
                  onLogout();
                }}
                aria-label="Keluar dari aplikasi"
                className={cn(
                  'group flex min-h-10 w-full items-center rounded-lg border border-rose-300/35 bg-rose-500/20 text-sm font-semibold text-rose-50 transition-colors duration-150 hover:border-rose-300/70 hover:bg-rose-600 hover:text-white dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-rose-200 dark:hover:border-rose-400/60 dark:hover:bg-rose-500/25 dark:hover:text-white',
                  collapsed
                    ? 'justify-center px-0'
                    : railOnMedium
                      ? 'justify-center px-0 lg:justify-start lg:gap-3 lg:px-3'
                      : 'gap-3 px-3',
                )}
              >
                <LogOut
                  className="h-[18px] w-[18px] shrink-0 text-rose-200 transition-colors group-hover:text-white dark:text-rose-300 dark:group-hover:text-white"
                  aria-hidden="true"
                />
                {!collapsed && (
                  <span className={cn('truncate', labelVisibilityClass)}>Keluar</span>
                )}
              </button>
            );

            return showIconTooltips ? (
              <Tooltip content="Keluar" side="right" className="flex w-full">
                {logoutButton}
              </Tooltip>
            ) : (
              logoutButton
            );
          })()}
        </div>
      )}
    </div>
  );
}

export function Sidebar({ permissions, institutionName, onLogout }: SidebarProps) {
  const location = useLocation();
  const sidebarCollapsed = useUiStore((s) => s.sidebarCollapsed);
  const mobileDrawerOpen = useUiStore((s) => s.mobileDrawerOpen);
  const setMobileDrawerOpen = useUiStore((s) => s.setMobileDrawerOpen);

  useEffect(() => {
    setMobileDrawerOpen(false);
  }, [location.pathname, location.search, setMobileDrawerOpen]);

  return (
    <>
      <aside
        aria-label="Sidebar navigasi"
        className="saas-shell-sidebar sidebar-surface fixed inset-y-0 left-0 z-40 hidden overflow-hidden border-r border-sidebar-line transition-[width] duration-200 md:block mobile-landscape:block"
      >
        <SidebarContent
          permissions={permissions}
          institutionName={institutionName}
          collapsed={sidebarCollapsed}
          railOnMedium
          onLogout={onLogout}
          showCollapseButton
        />
      </aside>

      <Drawer
        open={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        side="left"
        ariaLabel="Menu navigasi utama"
        className="sidebar-surface border-sidebar-line p-0"
      >
        <SidebarContent
          permissions={permissions}
          institutionName={institutionName}
          collapsed={false}
          onNavigate={() => setMobileDrawerOpen(false)}
          onLogout={onLogout}
        />
      </Drawer>
    </>
  );
}
