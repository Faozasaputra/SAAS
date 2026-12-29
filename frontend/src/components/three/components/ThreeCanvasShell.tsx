import { Canvas, useThree } from '@react-three/fiber';
import { Component, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { ACESFilmicToneMapping, SRGBColorSpace } from 'three';
import { cn } from '@/utils/cn';
import { useInViewport } from '../hooks/useInViewport';
import { isSoftwareWebGLRenderer, useWebGLSupport } from '../hooks/useWebGLSupport';

function SoftwareFramePacer({ active }: { active: boolean }) {
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    if (!active) return undefined;
    const timer = window.setInterval(() => {
      invalidate();
    }, 140);
    return () => window.clearInterval(timer);
  }, [active, invalidate]);

  return null;
}

class WebGLErrorBoundary extends Component<
  { fallback: ReactNode; onError?: () => void; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  override componentDidCatch() {
    this.props.onError?.();
  }

  override render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export interface ThreeCanvasShellProps {
  fallback: ReactNode;
  children: ReactNode;
  playing?: boolean;
  camera?: {
    fov?: number;
    position?: [number, number, number];
    near?: number;
    far?: number;
  };
  ariaLabel?: string;
  className?: string;
  onContextLostFallback?: () => void;
}

/**
 * Pembungkus kanvas React Three Fiber dengan:
 * - Deteksi ketersediaan WebGL & ErrorBoundary otomatis ke tampilan 2D fallback
 * - Penjedaan render loop (`frameloop="never"`) saat di luar viewport atau tab tersembunyi
 * - Pembatasan DPR [1, 1.5] & powerPreference="low-power" agar ringan di laptop menengah
 * - Pemulihan aman ke fallback 2D saat event `webglcontextlost` terjadi.
 */
export function ThreeCanvasShell({
  fallback,
  children,
  playing = true,
  camera = { fov: 30, position: [0, 2, 7.5], near: 0.1, far: 100 },
  ariaLabel,
  className,
  onContextLostFallback,
}: ThreeCanvasShellProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mountedRef = useRef(true);
  const cleanupListenerRef = useRef<(() => void) | null>(null);
  const onContextLostRef = useRef(onContextLostFallback);
  onContextLostRef.current = onContextLostFallback;

  const webglSupported = useWebGLSupport();
  const isVisible = useInViewport(containerRef);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cleanupListenerRef.current?.();
      cleanupListenerRef.current = null;
    };
  }, []);

  if (!webglSupported || contextLost) {
    return <>{fallback}</>;
  }

  const softwareRenderer = isSoftwareWebGLRenderer();
  const frameloop = !isVisible
    ? 'never'
    : softwareRenderer
      ? 'demand'
      : playing
        ? 'always'
        : 'demand';

  return (
    <WebGLErrorBoundary
      fallback={fallback}
      onError={() => {
        if (!mountedRef.current) return;
        setContextLost(true);
        onContextLostRef.current?.();
      }}
    >
      <div
        ref={containerRef}
        role={ariaLabel ? 'img' : undefined}
        aria-label={ariaLabel}
        className={cn('relative h-full w-full overflow-hidden', className)}
      >
        <Canvas
          dpr={softwareRenderer ? 0.75 : [1, 1.5]}
          frameloop={frameloop}
          camera={camera}
          gl={{
            antialias: !softwareRenderer,
            alpha: true,
            powerPreference: 'low-power',
            outputColorSpace: SRGBColorSpace,
            toneMapping: ACESFilmicToneMapping,
          }}
          onCreated={({ gl }) => {
            cleanupListenerRef.current?.();
            const canvas = gl.domElement;
            const handleLost = (event: Event) => {
              if (!mountedRef.current) return;
              event.preventDefault();
              setContextLost(true);
              onContextLostRef.current?.();
            };
            canvas.addEventListener('webglcontextlost', handleLost, { once: true });
            cleanupListenerRef.current = () => {
              canvas.removeEventListener('webglcontextlost', handleLost);
            };
          }}
        >
          <SoftwareFramePacer active={softwareRenderer && isVisible && playing} />
          <Suspense fallback={null}>{children}</Suspense>
        </Canvas>
      </div>
    </WebGLErrorBoundary>
  );
}
