import { Loader2, Search, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { classService } from '@/services/classService';
import { courseService } from '@/services/courseService';
import { lecturerService } from '@/services/lecturerService';
import { studentService } from '@/services/studentService';
import { useUiStore } from '@/stores/uiStore';
import { cn } from '@/utils/cn';

interface SearchResultEntry {
  key: string;
  title: string;
  detail: string;
  href: string;
}

export function GlobalSearchModal() {
  const { user, can } = useAuth();
  const navigate = useNavigate();
  const open = useUiStore((s) => s.globalSearchOpen);
  const setOpen = useUiStore((s) => s.setGlobalSearchOpen);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultEntry[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const debouncedQuery = useDebounce(query.trim(), 250);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const enabled = Boolean(user && !user.must_change_password);

  // Pintasan global Ctrl+K / Cmd+K
  useEffect(() => {
    if (!enabled) return undefined;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen(!useUiStore.getState().globalSearchOpen);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, setOpen]);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 10);
    } else {
      setQuery('');
      setResults([]);
      setActiveIndex(0);
    }
  }, [open]);

  // Focus trap saat modal terbuka
  useEffect(() => {
    if (!open) return undefined;
    const onTrap = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Tab' || !panelRef.current) return;
      const focusables = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'input:not([disabled]), button:not([disabled])',
        ),
      );
      if (focusables.length === 0) return;
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const active = document.activeElement as HTMLElement | null;
      if (event.shiftKey && (!active || active === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (!active || active === last)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onTrap);
    return () => document.removeEventListener('keydown', onTrap);
  }, [open]);

  useEffect(() => {
    if (!open || debouncedQuery.length < 2) {
      setResults([]);
      setIsSearching(false);
      return undefined;
    }

    let cancelled = false;
    setIsSearching(true);

    const run = async () => {
      const tasks: Array<Promise<SearchResultEntry[]>> = [];

      if (can('classes.read')) {
        tasks.push(
          classService
            .list({ q: debouncedQuery, per_page: 4 })
            .then((res) =>
              res.data.map((row) => ({
                key: `class-${row.id}`,
                title: row.label,
                detail: `Kelas · ${row.lecturer_name}`,
                href: `/kelas/${row.id}`,
              })),
            )
            .catch(() => []),
        );
      }

      if (can('students.list')) {
        tasks.push(
          studentService
            .list({ q: debouncedQuery, per_page: 4 })
            .then((res) =>
              res.data.map((row) => ({
                key: `student-${row.id}`,
                title: row.name,
                detail: `Mahasiswa · ${row.nim}`,
                href: `/mahasiswa/${row.id}`,
              })),
            )
            .catch(() => []),
        );
      }

      if (can('lecturers.write')) {
        tasks.push(
          lecturerService
            .list({ q: debouncedQuery, per_page: 4 })
            .then((res) =>
              res.data.map((row) => ({
                key: `lecturer-${row.id}`,
                title: row.name,
                detail: `Dosen · ${row.nidn}`,
                href: `/dosen/${row.id}`,
              })),
            )
            .catch(() => []),
        );
      }

      if (can('courses.read')) {
        tasks.push(
          courseService
            .list({ q: debouncedQuery, per_page: 4 })
            .then((res) =>
              res.data.map((row) => ({
                key: `course-${row.id}`,
                title: row.name,
                detail: `Mata kuliah · ${row.code}`,
                href: `/mata-kuliah?q=${encodeURIComponent(row.code)}`,
              })),
            )
            .catch(() => []),
        );
      }

      const groups = await Promise.all(tasks);
      if (cancelled) return;
      setResults(groups.flat());
      setActiveIndex(0);
      setIsSearching(false);
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [open, debouncedQuery, can]);

  if (!enabled || !open || typeof document === 'undefined') return null;

  const selectResult = (entry: SearchResultEntry) => {
    setOpen(false);
    navigate(entry.href);
  };

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      return;
    }
    if (event.key === 'ArrowDown' && results.length > 0) {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % results.length);
      return;
    }
    if (event.key === 'ArrowUp' && results.length > 0) {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
      return;
    }
    if (event.key === 'Enter' && results[activeIndex]) {
      event.preventDefault();
      selectResult(results[activeIndex]!);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-start justify-center p-3.5 pt-12 sm:pt-20 short-landscape:pt-3">
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.14 }}
        onClick={() => setOpen(false)}
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-[3px]"
      />
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Pencarian cepat"
        initial={{ opacity: 0, scale: 0.97, y: -8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        className="glass-elevated relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border"
      >
        <div className="flex items-center gap-3 border-b border-line px-4 py-3">
          {isSearching ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brand" aria-hidden="true" />
          ) : (
            <Search className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
          )}
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Cari kelas, mahasiswa, dosen, atau mata kuliah..."
            aria-label="Kata kunci pencarian global"
            className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink-subtle"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Tutup pencarian"
            className="relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-sunken hover:text-ink after:absolute after:-inset-1"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-80 short-landscape:max-h-52 overflow-y-auto p-2">
          {debouncedQuery.length < 2 ? (
            <p className="px-3 py-6 text-center text-xs text-ink-muted">
              Ketik minimal 2 karakter untuk mencari di seluruh modul yang diizinkan.
            </p>
          ) : isSearching ? (
            <div className="space-y-2 p-2" role="status">
              <div className="h-10 animate-pulse rounded-xl bg-sunken" />
              <div className="h-10 animate-pulse rounded-xl bg-sunken" />
            </div>
          ) : results.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-ink-muted">
              Tidak ada hasil untuk &ldquo;{debouncedQuery}&rdquo;.
            </p>
          ) : (
            <ul role="listbox" aria-label="Hasil pencarian">
              {results.map((item, idx) => (
                <li key={item.key} role="option" aria-selected={idx === activeIndex}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => selectResult(item)}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition',
                      idx === activeIndex ? 'bg-brand-soft text-brand-ink' : 'hover:bg-sunken',
                    )}
                  >
                    <strong className="truncate text-sm font-semibold">{item.title}</strong>
                    <span className="shrink-0 font-mono text-xs text-ink-muted">{item.detail}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </motion.div>
    </div>,
    document.body,
  );
}
