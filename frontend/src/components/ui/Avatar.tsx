import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/utils/cn';

export type AvatarSize = 'sm' | 'md' | 'lg' | 'xl';

export interface AvatarProps {
  name: string;
  photo?: string | null;
  size?: AvatarSize;
  className?: string;
}

const SIZE_CLASSES: Record<AvatarSize, string> = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-9 w-9 text-xs',
  lg: 'h-12 w-12 text-base',
  xl: 'h-28 w-28 text-3xl',
};

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return parts
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');
}

export function Avatar({ name, photo, size = 'md', className }: AvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [photo]);

  const showImage = Boolean(photo && !failed);

  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-soft font-bold tracking-wide text-brand-ink ring-1 ring-inset ring-emerald-700/15 dark:ring-emerald-300/20',
        SIZE_CLASSES[size],
        className,
      )}
    >
      {showImage ? (
        <img
          src={photo ?? undefined}
          alt=""
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        getInitials(name)
      )}
    </span>
  );
}

export interface PersonIdentityProps {
  name: string;
  subtitle?: string | null;
  photo?: string | null;
  href?: string;
  className?: string;
}

export function PersonIdentity({ name, subtitle, photo, href, className }: PersonIdentityProps) {
  return (
    <div className={cn('flex min-w-0 items-center gap-3 text-left', className)}>
      <Avatar name={name} photo={photo} />
      <div className="min-w-0">
        {href ? (
          <Link
            to={href}
            className="block truncate font-semibold text-ink hover:text-brand hover:underline"
          >
            {name}
          </Link>
        ) : (
          <strong className="block truncate font-semibold text-ink">{name}</strong>
        )}
        {subtitle && <span className="block truncate text-xs text-ink-muted">{subtitle}</span>}
      </div>
    </div>
  );
}
