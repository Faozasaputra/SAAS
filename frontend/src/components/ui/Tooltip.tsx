import { useId, useState, type ReactNode } from 'react';
import { cn } from '@/utils/cn';

export interface TooltipProps {
  content: ReactNode;
  side?: 'top' | 'right' | 'bottom';
  disabled?: boolean;
  children: ReactNode;
}

export function Tooltip({ content, side = 'top', disabled = false, children }: TooltipProps) {
  const [visible, setVisible] = useState(false);
  const tooltipId = useId();

  if (disabled || !content) {
    return <>{children}</>;
  }

  const sideClass =
    side === 'right'
      ? 'left-[calc(100%+0.5rem)] top-1/2 -translate-y-1/2'
      : side === 'bottom'
        ? 'top-[calc(100%+0.4rem)] left-1/2 -translate-x-1/2'
        : 'bottom-[calc(100%+0.4rem)] left-1/2 -translate-x-1/2';

  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      {visible && (
        <span
          id={tooltipId}
          role="tooltip"
          className={cn(
            'pointer-events-none absolute z-[65] whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white shadow-md dark:bg-slate-700',
            sideClass,
          )}
        >
          {content}
        </span>
      )}
    </span>
  );
}
