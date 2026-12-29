import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

configure({ asyncUtilTimeout: 5000 });

class MemoryStorage implements Storage {
  private store = new Map<string, string>();
  get length(): number {
    return this.store.size;
  }
  clear(): void {
    this.store.clear();
  }
  getItem(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) ?? null) : null;
  }
  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
}

const memoryLocalStorage = new MemoryStorage();
Object.defineProperty(globalThis, 'localStorage', {
  value: memoryLocalStorage,
  configurable: true,
  writable: true,
});
if (typeof window !== 'undefined') {
  Object.defineProperty(window, 'localStorage', {
    value: memoryLocalStorage,
    configurable: true,
    writable: true,
  });
}

// Jembatan kompatibilitas JSDOM AbortSignal <-> Node Undici Request untuk React Router v6/v7 di lingkungan Vitest
if (typeof globalThis.Request === 'function') {
  const NativeRequest = globalThis.Request;
  class JsdomCompatibleRequest extends NativeRequest {
    private _jsdomSignal?: AbortSignal;

    constructor(input: RequestInfo | URL, init?: RequestInit) {
      if (init && init.signal) {
        try {
          super(input, init);
        } catch {
          const { signal, ...rest } = init;
          super(input, rest);
          this._jsdomSignal = signal ?? undefined;
        }
      } else {
        super(input, init);
      }
    }

    override get signal(): AbortSignal {
      return this._jsdomSignal ?? super.signal;
    }
  }

  globalThis.Request = JsdomCompatibleRequest as typeof Request;
  if (typeof window !== 'undefined') {
    window.Request = JsdomCompatibleRequest as typeof Request;
  }
}

afterEach(() => {
  cleanup();
  memoryLocalStorage.clear();
});

if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

// Polyfill ResizeObserver agar Recharts ResponsiveContainer mengukur dimensi SVG dengan bersih di JSDOM
if (typeof globalThis.ResizeObserver === 'undefined') {
  class MockResizeObserver implements ResizeObserver {
    private callback: ResizeObserverCallback;

    constructor(callback: ResizeObserverCallback) {
      this.callback = callback;
    }

    observe(target: Element): void {
      const rect = {
        x: 0,
        y: 0,
        width: 640,
        height: 260,
        top: 0,
        left: 0,
        bottom: 260,
        right: 640,
        toJSON: () => ({}),
      } as DOMRectReadOnly;

      if (target instanceof HTMLElement && target.clientWidth === 0 && target.clientHeight === 0) {
        Object.defineProperty(target, 'clientWidth', { configurable: true, value: 640 });
        Object.defineProperty(target, 'clientHeight', { configurable: true, value: 260 });
        Object.defineProperty(target, 'offsetWidth', { configurable: true, value: 640 });
        Object.defineProperty(target, 'offsetHeight', { configurable: true, value: 260 });
        target.getBoundingClientRect = () => rect as DOMRect;
      }

      this.callback(
        [
          {
            target,
            contentRect: rect,
            borderBoxSize: [{ inlineSize: 640, blockSize: 260 }],
            contentBoxSize: [{ inlineSize: 640, blockSize: 260 }],
            devicePixelContentBoxSize: [{ inlineSize: 640, blockSize: 260 }],
          },
        ],
        this,
      );
    }

    unobserve(): void {}

    disconnect(): void {}
  }

  globalThis.ResizeObserver = MockResizeObserver;
  if (typeof window !== 'undefined') {
    window.ResizeObserver = MockResizeObserver;
  }
}
