import type { ReactNode } from 'react';
import { ThemeToggle } from '@/components/layout/ThemeToggle';

export interface AuthLayoutProps {
  visual: ReactNode;
  children: ReactNode;
}

export function AuthLayout({ visual, children }: AuthLayoutProps) {
  return (
    <div className="bg-ambient-canvas relative grid min-h-dvh grid-cols-1 grid-rows-[minmax(196px,28dvh)_1fr] text-ink mobile-landscape:grid-cols-[minmax(240px,0.95fr)_minmax(320px,1.05fr)] mobile-landscape:grid-rows-1 lg:grid-cols-[minmax(0,1.28fr)_minmax(448px,1fr)] lg:grid-rows-1">
      <div className="relative z-10 h-full">{visual}</div>

      <div className="fixed right-4 top-4 z-20 rounded-lg border border-line bg-surface/90 shadow-card backdrop-blur-md short-landscape:right-3 short-landscape:top-2.5">
        <ThemeToggle />
      </div>

      <main className="relative z-10 flex items-center justify-center px-5 py-8 sm:px-10 lg:px-14 short-landscape:py-3">
        <div className="relative w-full max-w-[408px] overflow-hidden rounded-2xl border border-line bg-surface p-7 shadow-float sm:p-8 short-landscape:p-4">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-emerald-600/80 via-teal-500/75 to-sky-500/70"
          />
          {children}
        </div>
      </main>
    </div>
  );
}
