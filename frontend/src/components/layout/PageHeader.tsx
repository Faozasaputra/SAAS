import { useEffect, type ReactNode } from 'react';
import { appEnv } from '@/utils/env';
import { cn } from '@/utils/cn';

export interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  badge?: ReactNode;
  className?: string;
}

export function PageHeader({ title, description, actions, badge, className }: PageHeaderProps) {
  useEffect(() => {
    document.title = `${title} | ${appEnv.appName}`;
  }, [title]);

  return (
    <header
      className={cn(
        'mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-line/70 pb-5 short-landscape:mb-4 short-landscape:pb-3',
        className,
      )}
    >
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-editorial text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[2.1rem]">
            {title}
          </h1>
          {badge}
        </div>
        {description && (
          <p className="max-w-2xl text-sm leading-relaxed text-ink-muted sm:text-[15px]">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">{actions}</div>
      )}
    </header>
  );
}
