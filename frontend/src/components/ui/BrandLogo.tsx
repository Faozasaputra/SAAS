import { cn } from '@/utils/cn';

interface BrandLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'h-7 w-7',
  md: 'h-9 w-9',
  lg: 'h-11 w-11',
};

export function BrandLogo({ className, size = 'md' }: BrandLogoProps) {
  return (
    <svg
      viewBox="0 0 36 36"
      aria-hidden="true"
      className={cn('shrink-0', SIZE_CLASSES[size], className)}
    >
      <path d="M18 17 34 25 18 33 2 25z" fill="#0b6b4f" />
      <path d="M18 10 34 18 18 26 2 18z" fill="#3d9f7b" fillOpacity="0.92" />
      <path d="M18 3 34 11 18 19 2 11z" fill="#a9dcc6" />
      <path d="m13 11 4 2.2L24 9" fill="none" stroke="#10231e" strokeWidth="2" />
    </svg>
  );
}
