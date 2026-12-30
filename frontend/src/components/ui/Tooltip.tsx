import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/utils/cn';

export interface TooltipProps {
  content: ReactNode;
  side?: 'top' | 'right' | 'bottom';
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}

export function Tooltip({
  content,
  side = 'top',
  disabled = false,
  className,
  children,
}: TooltipProps) {
  const [visible, setVisible] = useState(false);
  const [style, setStyle] = useState<CSSProperties | null>(null);
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const tooltipId = useId();

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (side === 'right') {
      setStyle({
        position: 'fixed',
        left: `${Math.round(rect.right + 10)}px`,
        top: `${Math.round(rect.top + rect.height / 2)}px`,
        transform: 'translateY(-50%)',
      });
    } else if (side === 'bottom') {
      setStyle({
        position: 'fixed',
        left: `${Math.round(rect.left + rect.width / 2)}px`,
        top: `${Math.round(rect.bottom + 8)}px`,
        transform: 'translateX(-50%)',
      });
    } else {
      setStyle({
        position: 'fixed',
        left: `${Math.round(rect.left + rect.width / 2)}px`,
        top: `${Math.round(rect.top - 8)}px`,
        transform: 'translate(-50%, -100%)',
      });
    }
  }, [side]);

  useLayoutEffect(() => {
    if (!visible) return;
    updatePosition();
  }, [visible, updatePosition]);

  useEffect(() => {
    if (!visible) return undefined;
    const onScrollOrResize = () => updatePosition();
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [visible, updatePosition]);

  if (disabled || !content) {
    return <>{children}</>;
  }

  const enhancedChild = isValidElement(children)
    ? cloneElement(children as ReactElement<{ 'aria-describedby'?: string }>, {
        'aria-describedby': visible ? tooltipId : undefined,
      })
    : children;

  const tooltipNode =
    visible && style ? (
      <span
        id={tooltipId}
        role="tooltip"
        style={style}
        className="pointer-events-none z-[95] whitespace-nowrap rounded-lg border border-line-strong bg-elevated px-3 py-1.5 text-xs font-semibold text-ink shadow-float"
      >
        {content}
      </span>
    ) : null;

  return (
    <span
      ref={triggerRef}
      className={cn('relative inline-flex', className)}
      onMouseEnter={() => {
        updatePosition();
        setVisible(true);
      }}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => {
        updatePosition();
        setVisible(true);
      }}
      onBlur={() => setVisible(false)}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && visible) {
          setVisible(false);
        }
      }}
    >
      {enhancedChild}
      {tooltipNode &&
        (typeof document !== 'undefined' ? createPortal(tooltipNode, document.body) : tooltipNode)}
    </span>
  );
}
