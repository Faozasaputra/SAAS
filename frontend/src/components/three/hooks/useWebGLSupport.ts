import { useEffect, useState } from 'react';

let cachedSupport: boolean | null = null;
let cachedSoftwareRenderer = false;

const SOFTWARE_RENDERER_RE = /SwiftShader|llvmpipe|Software|Basic Render/i;

/**
 * Memeriksa ketersediaan WebGL2 atau WebGL1 dengan aman tanpa membocorkan konteks GPU,
 * sekaligus mendeteksi rasterizer berbasis CPU (SwiftShader / Basic Render Driver / VM)
 * agar pipeline 3D otomatis menurunkan beban render tanpa membuat form atau UI lambat.
 */
export function detectWebGLSupport(): boolean {
  if (cachedSupport !== null) return cachedSupport;
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    cachedSupport = false;
    cachedSoftwareRenderer = false;
    return false;
  }

  if (
    typeof window.WebGLRenderingContext === 'undefined' &&
    typeof window.WebGL2RenderingContext === 'undefined'
  ) {
    cachedSupport = false;
    cachedSoftwareRenderer = false;
    return false;
  }

  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2', { powerPreference: 'low-power' }) ??
      canvas.getContext('webgl', { powerPreference: 'low-power' });
    if (!gl) {
      cachedSupport = false;
      cachedSoftwareRenderer = false;
      return false;
    }
    if ('getExtension' in gl && typeof gl.getExtension === 'function') {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const rendererName = String(
        (dbg && 'getParameter' in gl
          ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)
          : undefined) ??
          ('getParameter' in gl ? gl.getParameter(gl.RENDERER) : '') ??
          '',
      );
      cachedSoftwareRenderer = SOFTWARE_RENDERER_RE.test(rendererName);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    cachedSupport = true;
    return true;
  } catch {
    cachedSupport = false;
    cachedSoftwareRenderer = false;
    return false;
  }
}

export function isSoftwareWebGLRenderer(): boolean {
  if (cachedSupport === null) {
    detectWebGLSupport();
  }
  return cachedSoftwareRenderer;
}

export function resetWebGLSupportCacheForTest(override: boolean | null = null): void {
  cachedSupport = override;
  cachedSoftwareRenderer = false;
}

export function useWebGLSupport(): boolean {
  const [supported, setSupported] = useState<boolean>(() => detectWebGLSupport());

  useEffect(() => {
    setSupported(detectWebGLSupport());
  }, []);

  return supported;
}
