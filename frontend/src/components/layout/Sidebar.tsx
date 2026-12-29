import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useEffect } from 'react';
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
}

function isRouteActive(pathname: string, targetUrl: string): boolean {
  if (targetUrl === '/') return pathname === '/';
  return pathname === targetUrl || pathname.startsWith(`${targetUrl}/`);
}

function SidebarContent({
  permissions,
  institutionName = 'Sistem Akademik',
  collapsed,
  onNavigate,
  showCollapseButton = false,
}: {
  permissions: ReadonlySet<Permission>;
  institutionName?: string;
  collapsed: boolean;
  onNavigate?: () => void;
  showCollapseButton?: boolean;
}) {
  const location = useLocation();
  const toggleSidebarCollapsed = useUiStore((s) => s.toggleSidebarCollapsed);
  const menuGroups = buildMenuGroups(permissions);

  return (
    <div className="flex h-full flex-col bg-slate-900 text-slate-100 dark:bg-slate-950">
      <div
        className={cn(
          'flex items-center border-b border-slate-800 px-4 py-4',
          collapsed ? 'justify-center' : 'justify-between gap-3',
        )}
      >
        <Link
          to="/"
          onClick={onNavigate}
          className="flex min-w-0 items-center gap-3 text-slate-50 no-underline"
        >
          <BrandLogo size="md" />
          {!collapsed && (
            <div className="min-w-0">
              <strong className="block font-display text-base font-bold leading-tight tracking-tight">
                SAAS
              </strong>
              <span className="block truncate text-xs text-slate-400">{institutionName}</span>
            </div>
          )}
        </Link>

        {showCollapseButton && !collapsed && (
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            aria-label="Ciutkan sidebar"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <nav aria-label="Menu utama" className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
        {Object.entries(menuGroups).map(([groupName, items]) => (
          <div key={groupName} className="space-y-1">
            {!collapsed && (
              <h2 className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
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
                      'flex min-h-10 w-full items-center rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                      collapsed ? 'justify-center' : 'gap-3',
                      active
                        ? 'bg-emerald-500/15 font-semibold text-emerald-300 ring-1 ring-inset ring-emerald-500/30'
                        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white',
                    )}
                  >
                    <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                    {!collapsed && <span className="truncate">{item.name}</span>}
                  </Link>
                );

                return (
                  <li key={item.url}>
                    {collapsed ? (
                      <Tooltip content={item.name} side="right">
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

      {showCollapseButton && collapsed && (
        <div className="border-t border-slate-800 p-3 text-center">
          <Tooltip content="Perluas sidebar" side="right">
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              aria-label="Perluas sidebar"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white"
            >
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            </button>
          </Tooltip>
        </div>
      )}
    </div>
  );
}

export function Sidebar({ permissions, institutionName }: SidebarProps) {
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
        className={cn(
          'fixed inset-y-0 left-0 z-40 hidden border-r border-slate-800 transition-[width] duration-200 lg:block',
          sidebarCollapsed ? 'w-sidebar-collapsed' : 'w-sidebar',
        )}
      >
        <SidebarContent
          permissions={permissions}
          institutionName={institutionName}
          collapsed={sidebarCollapsed}
          showCollapseButton
        />
      </aside>

      <Drawer
        open={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        side="left"
        ariaLabel="Menu navigasi utama"
        className="border-slate-800 bg-slate-900 p-0"
      >
        <SidebarContent
          permissions={permissions}
          institutionName={institutionName}
          collapsed={false}
          onNavigate={() => setMobileDrawerOpen(false)}
        />
      </Drawer>
    </>
  );
}
