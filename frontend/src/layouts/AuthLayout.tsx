import type { ReactNode } from 'react';
import { ThemeToggle } from '@/components/layout/ThemeToggle';

export interface AuthLayoutProps {
  visual: ReactNode;
  children: ReactNode;
}

export function AuthLayout({ visual, children }: AuthLayoutProps) {
  return (
    <div className="relative grid min-h-dvh grid-cols-1 grid-rows-[minmax(220px,32dvh)_1fr] bg-surface text-ink lg:grid-cols-[minmax(0,1.3fr)_minmax(420px,1fr)] lg:grid-rows-1">
      {visual}

      <div className="fixed right-4 top-4 z-20 rounded-xl border border-line bg-surface/80 backdrop-blur-md">
        <ThemeToggle />
      </div>

      <main className="flex items-center justify-center px-5 py-8 sm:px-10 lg:px-14">
        <div className="w-full max-w-[390px]">{children}</div>
      </main>
    </div>
  );
}
