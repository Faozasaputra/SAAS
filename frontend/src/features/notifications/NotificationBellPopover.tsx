import { useQueryClient } from '@tanstack/react-query';
import { Bell, Volume2, VolumeX } from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/States';
import { useAuth } from '@/hooks/useAuth';
import { notificationService } from '@/services/notificationService';
import { queryKeys } from '@/services/queryKeys';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { useToastStore } from '@/stores/toastStore';
import type { AlertPriority, NotificationItem } from '@/types/domain';
import { cn } from '@/utils/cn';
import { ensureAudioUnlockListeners, playAlarmBeep } from '@/utils/alarmAudio';
import { formatDateTime } from '@/utils/format';

const PRIORITY_RANK: Record<AlertPriority, number> = {
  information: 0,
  recovery: 0,
  warning: 1,
  critical: 2,
};

function readLastSeenId(storageKey: string): number {
  try {
    return Number(localStorage.getItem(storageKey)) || 0;
  } catch {
    return 0;
  }
}

function writeLastSeenId(storageKey: string, id: number): void {
  try {
    localStorage.setItem(storageKey, String(id));
  } catch {
    // Abaikan bila penyimpanan lokal diblokir.
  }
}

export interface NotificationBellPopoverProps {
  enablePollingInTest?: boolean;
}

export function NotificationBellPopover({
  enablePollingInTest = false,
}: NotificationBellPopoverProps) {
  const { user, can, persistPreferences } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const pushToast = useToastStore((s) => s.pushToast);
  const sound = usePreferencesStore((s) => s.sound);
  const browser = usePreferencesStore((s) => s.browser);

  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [bellRingKey, setBellRingKey] = useState(0);
  const [panelItems, setPanelItems] = useState<NotificationItem[]>([]);
  const [isLoadingPanel, setIsLoadingPanel] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const canRead = Boolean(user && !user.must_change_password && can('notifications.read'));
  const storageKey = `saas-terakhir-${user?.username ?? 'guest'}`;

  useEffect(() => {
    ensureAudioUnlockListeners();
  }, []);

  const loadPanelItems = useCallback(async () => {
    if (!canRead) return;
    setIsLoadingPanel(true);
    setPanelError(null);
    try {
      const res = await notificationService.list({ per_page: 6 });
      setPanelItems(res.data);
      setUnreadCount(res.meta.counts.unread);
    } catch (error) {
      setPanelError(
        error instanceof Error ? error.message : 'Gagal memuat daftar notifikasi.',
      );
    } finally {
      setIsLoadingPanel(false);
    }
  }, [canRead]);

  // Polling berkala dengan interval dinamis dari server (/api/notifications/poll)
  useEffect(() => {
    if (!canRead) return undefined;
    if (import.meta.env.MODE === 'test' && !enablePollingInTest) return undefined;

    let cancelled = false;
    let timerId: number | undefined;
    let lastId = readLastSeenId(storageKey);

    const runPoll = async () => {
      let nextIntervalSec = 30;
      try {
        lastId = Math.max(lastId, readLastSeenId(storageKey));
        const res = await notificationService.poll(lastId);
        if (cancelled) return;

        nextIntervalSec = Math.max(5, res.interval || 30);
        setUnreadCount(res.unread);

        const prevStored = readLastSeenId(storageKey);
        const fresh = res.items.filter((item) => item.id > prevStored);

        if (res.items.length > 0) {
          lastId = Math.max(lastId, ...res.items.map((item) => item.id));
          writeLastSeenId(storageKey, lastId);
          void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
        }

        const minRank = PRIORITY_RANK[res.alarm_priority] ?? 1;
        const urgent = fresh.filter(
          (item) => PRIORITY_RANK[item.priority] >= minRank || item.category === 'tugas',
        );

        if (urgent.length > 0) {
          const top = urgent.reduce((a, b) =>
            PRIORITY_RANK[b.priority] > PRIORITY_RANK[a.priority] ? b : a,
          );
          setBellRingKey((k) => k + 1);
          pushToast({
            title:
              urgent.length > 1
                ? `${top.title}, dan ${urgent.length - 1} lainnya`
                : top.title,
            variant:
              top.priority === 'critical'
                ? 'danger'
                : top.priority === 'warning'
                  ? 'warning'
                  : 'default',
          });

          if (PRIORITY_RANK[top.priority] > 0) {
            playAlarmBeep(top.priority);
          }

          if (
            browser &&
            typeof document !== 'undefined' &&
            document.hidden &&
            typeof window !== 'undefined' &&
            typeof window.Notification !== 'undefined' &&
            window.Notification.permission === 'granted'
          ) {
            const desktopNote = new window.Notification(top.title, {
              body: top.body,
              tag: `saas-${top.id}`,
            });
            desktopNote.onclick = () => {
              window.focus();
              navigate(top.link ?? '/notifikasi');
            };
          }
        }
      } catch {
        // Dicoba kembali pada putaran berikutnya.
      }

      if (!cancelled) {
        timerId = window.setTimeout(() => {
          void runPoll();
        }, nextIntervalSec * 1000);
      }
    };

    void runPoll();

    return () => {
      cancelled = true;
      if (timerId !== undefined) {
        window.clearTimeout(timerId);
      }
    };
  }, [
    canRead,
    enablePollingInTest,
    storageKey,
    browser,
    pushToast,
    navigate,
    queryClient,
  ]);

  // Sinkronkan jumlah unread bila halaman /notifikasi memperbarui data
  useEffect(() => {
    const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
      if (
        event.type === 'updated' &&
        Array.isArray(event.query.queryKey) &&
        event.query.queryKey[0] === 'notifications' &&
        event.query.queryKey[1] === 'list'
      ) {
        const data = event.query.state.data as
          | { meta?: { counts?: { unread?: number } } }
          | undefined;
        if (typeof data?.meta?.counts?.unread === 'number') {
          setUnreadCount(data.meta.counts.unread);
        }
      }
    });
    return unsubscribe;
  }, [queryClient]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!canRead) return null;

  const togglePopover = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      void loadPanelItems();
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.bulk({ action: 'read', all: true });
      await loadPanelItems();
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    } catch (error) {
      pushToast({
        title: 'Gagal memperbarui notifikasi',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    }
  };

  const handleToggleSound = async () => {
    const nextSound = !sound;
    try {
      await persistPreferences({ sound: nextSound });
      if (nextSound) {
        playAlarmBeep('warning');
      }
    } catch (error) {
      pushToast({
        title: 'Gagal mengubah pengaturan suara',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    }
  };

  const handleItemClick = (item: NotificationItem) => {
    setOpen(false);
    if (!item.read_at) {
      setUnreadCount((c) => Math.max(0, c - 1));
      void notificationService
        .setRead(item.id, true)
        .then(() => queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all }))
        .catch(() => {});
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={togglePopover}
        aria-expanded={open}
        aria-label={
          unreadCount > 0 ? `Notifikasi, ${unreadCount} belum dibaca` : 'Notifikasi'
        }
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted transition hover:bg-sunken hover:text-ink"
      >
        <Bell
          key={bellRingKey}
          className={cn('h-5 w-5', bellRingKey > 0 && 'animate-bell-wiggle')}
          aria-hidden="true"
        />
        {unreadCount > 0 && (
          <span className="absolute right-1 top-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-danger px-1 py-0.5 text-[11px] font-bold leading-none text-white tabular-nums">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <motion.div
          role="dialog"
          aria-label="Panel notifikasi"
          initial={{ opacity: 0, y: -6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.15, ease: 'easeOut' }}
          className="glass-elevated fixed inset-x-3 top-16 z-50 overflow-hidden rounded-2xl border sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96"
        >
          <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <h2 className="font-display text-sm font-bold text-ink">Notifikasi</h2>
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <Button variant="ghost" size="sm" onClick={() => void handleMarkAllRead()}>
                  Tandai semua dibaca
                </Button>
              )}
              <button
                type="button"
                aria-label={
                  sound ? 'Matikan suara peringatan' : 'Aktifkan suara peringatan'
                }
                aria-pressed={sound}
                onClick={() => void handleToggleSound()}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted transition hover:bg-sunken hover:text-ink after:absolute after:-inset-1"
              >
                {sound ? (
                  <Volume2 className="h-4 w-4 text-brand" aria-hidden="true" />
                ) : (
                  <VolumeX className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </header>

          <div className="max-h-96 short-landscape:max-h-56 overflow-y-auto">
            {isLoadingPanel ? (
              <div className="space-y-2.5 p-4">
                <div className="h-12 animate-pulse rounded-xl bg-sunken" />
                <div className="h-12 animate-pulse rounded-xl bg-sunken" />
              </div>
            ) : panelError ? (
              <p className="px-4 py-6 text-center text-xs text-danger-ink">{panelError}</p>
            ) : panelItems.length === 0 ? (
              <EmptyState title="Belum ada notifikasi" className="py-6" />
            ) : (
              <ul className="divide-y divide-line">
                {panelItems.map((item) => (
                  <li key={item.id}>
                    <Link
                      to={item.link ?? '/notifikasi'}
                      onClick={() => handleItemClick(item)}
                      className="block px-4 py-3 transition hover:bg-sunken/70"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <strong className="text-xs font-semibold text-ink">
                          {item.title}
                        </strong>
                        {!item.read_at && <Badge variant="brand">Baru</Badge>}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                        <span>
                          {item.source ?? 'Sistem'}, {formatDateTime(item.created_at)}
                        </span>
                        {(item.priority === 'critical' || item.priority === 'warning') && (
                          <StatusBadge status={item.priority} />
                        )}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <footer className="border-t border-line bg-sunken/40 px-4 py-2.5 text-center">
            <Link
              to="/notifikasi"
              onClick={() => setOpen(false)}
              className="text-xs font-semibold text-brand hover:underline"
            >
              Buka semua notifikasi
            </Link>
          </footer>
        </motion.div>
      )}
    </div>
  );
}
