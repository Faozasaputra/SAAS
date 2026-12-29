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
        'mb-5 flex flex-wrap items-end justify-between gap-4',
        className,
      )}
    >
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-[1.65rem]">
            {title}
          </h1>
          {badge}
        </div>
        {description && <p className="max-w-2xl text-sm text-ink-muted">{description}</p>}
      </div>
      {actions && (
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">{actions}</div>
      )}
    </header>
  );
}
