import { useEffect, useState, type ReactNode } from 'react';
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
  const activeTab = items.find((item) => item.key === currentKey) ?? items[0];

  const handleSelect = (key: string) => {
    if (controlledKey === undefined) {
      setInternalKey(key);
    }
    if (syncHash) {
      navigate(`${location.pathname}${location.search}#${key}`, { replace: true });
    }
    onChange?.(key);
  };

  return (
    <div className={cn('space-y-4', className)}>
      <div
        role="tablist"
        className="flex gap-1 overflow-x-auto border-b border-line"
      >
        {items.map((item) => {
          const selected = item.key === activeTab?.key;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => handleSelect(item.key)}
              className={cn(
                'inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-semibold transition-colors',
                selected
                  ? 'border-brand text-brand'
                  : 'border-transparent text-ink-muted hover:border-line-strong hover:text-ink',
              )}
            >
              {item.label}
              {item.tally !== undefined && (
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-xs tabular-nums',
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
        <div role="tabpanel" className="min-w-0">
          {activeTab.content}
        </div>
      )}
    </div>
  );
}
