import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { cn } from '@/utils/cn';

export interface TabItem {
  key: string;
  label: string;
  tally?: number;
  content: ReactNode;
}

export interface TabsProps {
  items: readonly TabItem[];
  defaultKey?: string;
  activeKey?: string;
  onChange?: (key: string) => void;
  /**
   * Bila syncHash = true, tab tersinkronisasi dengan hash URL (#peserta, #nilai, #berkas, dll.)
   * sehingga 100% kompatibel dengan deep-link notifikasi dari backend & worker Flask.
   */
  syncHash?: boolean;
  className?: string;
}

export function Tabs({
  items,
  defaultKey,
  activeKey: controlledKey,
  onChange,
  syncHash = false,
  className,
}: TabsProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const baseId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const resolveHashKey = (): string => {
    const hash = location.hash.replace(/^#/, '');
    if (syncHash && hash && items.some((item) => item.key === hash)) {
      return hash;
    }
    return defaultKey && items.some((item) => item.key === defaultKey)
      ? defaultKey
      : (items[0]?.key ?? '');
  };

  const [internalKey, setInternalKey] = useState<string>(resolveHashKey);

  useEffect(() => {
    if (syncHash) {
      const hash = location.hash.replace(/^#/, '');
      if (hash && items.some((item) => item.key === hash)) {
        setInternalKey(hash);
      }
    }
  }, [syncHash, location.hash, items]);

  const currentKey = controlledKey ?? internalKey;
  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.key === currentKey),
  );
  const activeTab = items[activeIndex] ?? items[0];

  const handleSelect = (key: string) => {
    if (controlledKey === undefined) {
      setInternalKey(key);
    }
    if (syncHash) {
      navigate(`${location.pathname}${location.search}#${key}`, { replace: true });
    }
    onChange?.(key);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (items.length <= 1) return;
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      nextIndex = (index + 1) % items.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + items.length) % items.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = items.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const target = items[nextIndex];
      if (target) {
        handleSelect(target.key);
        tabRefs.current[nextIndex]?.focus();
      }
    }
  };

  return (
    <div className={cn('space-y-4', className)}>
      <div
        role="tablist"
        aria-orientation="horizontal"
        className="flex gap-1 overflow-x-auto border-b border-line pb-px"
      >
        {items.map((item, idx) => {
          const selected = item.key === activeTab?.key;
          const tabId = `${baseId}-tab-${item.key}`;
          const panelId = `${baseId}-panel-${item.key}`;

          return (
            <button
              key={item.key}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              id={tabId}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={panelId}
              tabIndex={selected ? 0 : -1}
              onClick={() => handleSelect(item.key)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={cn(
                'inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold transition-all',
                selected
                  ? 'border-brand text-ink'
                  : 'border-transparent text-ink-muted hover:border-line-strong hover:text-ink',
              )}
            >
              {item.label}
              {item.tally !== undefined && (
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-xs font-bold tabular-nums transition-colors',
                    selected ? 'bg-brand-soft text-brand-ink' : 'bg-sunken text-ink-muted',
                  )}
                >
                  {item.tally}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeTab && (
        <div
          id={`${baseId}-panel-${activeTab.key}`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${activeTab.key}`}
          className="min-w-0"
        >
          {activeTab.content}
        </div>
      )}
    </div>
  );
}
