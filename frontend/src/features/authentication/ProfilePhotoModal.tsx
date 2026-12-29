import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { authService } from '@/services/authService';
import { useToastStore } from '@/stores/toastStore';

const CANVAS_SIDE = 512;
const MAX_SOURCE_BYTES = 12 * 1024 * 1024;
const MIN_DIMENSION_PX = 96;

export interface ProfilePhotoModalProps {
  file: File | null;
  onClose: () => void;
  onSaved: (photoUrl: string | null) => void;
}

export function validatePhotoFileMeta(file: File): string | null {
  if (!['image/jpeg', 'image/png'].includes(file.type)) {
    return 'Gunakan foto JPG, JPEG, atau PNG.';
  }
  if (file.size > MAX_SOURCE_BYTES) {
    return 'Ukuran foto asli maksimal 12 MB.';
  }
  return null;
}

export function ProfilePhotoModal({ file, onClose, onSaved }: ProfilePhotoModalProps) {
  const zoomId = useId();
  const pushToast = useToastStore((s) => s.pushToast);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bitmapRef = useRef<ImageBitmap | HTMLImageElement | null>(null);
  const offsetRef = useRef({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [isReady, setIsReady] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const drawCanvas = useCallback(
    (zoomValue: number) => {
      const canvas = canvasRef.current;
      const source = bitmapRef.current;
      if (!canvas || !source) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const srcW = source.width;
      const srcH = source.height;
      const scale = (CANVAS_SIDE / Math.min(srcW, srcH)) * zoomValue;
      const drawW = srcW * scale;
      const drawH = srcH * scale;
      const limitX = (drawW - CANVAS_SIDE) / 2;
      const limitY = (drawH - CANVAS_SIDE) / 2;

      offsetRef.current.x = Math.max(-limitX, Math.min(limitX, offsetRef.current.x));
      offsetRef.current.y = Math.max(-limitY, Math.min(limitY, offsetRef.current.y));

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, CANVAS_SIDE, CANVAS_SIDE);
      ctx.drawImage(
        source,
        (CANVAS_SIDE - drawW) / 2 + offsetRef.current.x,
        (CANVAS_SIDE - drawH) / 2 + offsetRef.current.y,
        drawW,
        drawH,
      );
    },
    [],
  );

  useEffect(() => {
    if (!file) {
      bitmapRef.current = null;
      setIsReady(false);
      setErrorMessage(null);
      setZoom(1);
      offsetRef.current = { x: 0, y: 0 };
      return undefined;
    }

    let cancelled = false;
    setErrorMessage(null);
    setIsReady(false);
    setZoom(1);
    offsetRef.current = { x: 0, y: 0 };

    const metaErr = validatePhotoFileMeta(file);
    if (metaErr) {
      setErrorMessage(metaErr);
      return undefined;
    }

    const loadBitmap = async () => {
      try {
        if (typeof createImageBitmap === 'function') {
          const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
          if (cancelled) {
            bmp.close?.();
            return;
          }
          if (Math.min(bmp.width, bmp.height) < MIN_DIMENSION_PX) {
            bmp.close?.();
            setErrorMessage('Foto terlalu kecil. Sisi terpendek minimal 96 piksel.');
            return;
          }
          bitmapRef.current = bmp;
          setIsReady(true);
          window.requestAnimationFrame(() => drawCanvas(1));
        } else {
          // Lingkungan non-bitmap (mis. JSDOM pengujian): izinkan simpan berkas langsung ke server
          setIsReady(true);
        }
      } catch {
        if (!cancelled) {
          setErrorMessage('Berkas ini bukan foto yang valid.');
        }
      }
    };

    void loadBitmap();

    return () => {
      cancelled = true;
      if (bitmapRef.current && 'close' in bitmapRef.current) {
        bitmapRef.current.close?.();
      }
      bitmapRef.current = null;
    };
  }, [file, drawCanvas]);

  useEffect(() => {
    if (isReady) {
      drawCanvas(zoom);
    }
  }, [zoom, isReady, drawCanvas]);

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = event.currentTarget;
    if (!canvas.hasPointerCapture?.(event.pointerId)) return;
    const ratio = CANVAS_SIDE / Math.max(canvas.clientWidth, 1);
    offsetRef.current.x += event.movementX * ratio;
    offsetRef.current.y += event.movementY * ratio;
    drawCanvas(zoom);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    const stepMap: Record<string, [number, number]> = {
      ArrowLeft: [-12, 0],
      ArrowRight: [12, 0],
      ArrowUp: [0, -12],
      ArrowDown: [0, 12],
    };
    const delta = stepMap[event.key];
    if (!delta) return;
    event.preventDefault();
    offsetRef.current.x += delta[0];
    offsetRef.current.y += delta[1];
    drawCanvas(zoom);
  };

  const handleSave = async () => {
    if (!file) return;
    setIsSaving(true);
    setErrorMessage(null);
    try {
      let uploadBlob: Blob = file;
      const canvas = canvasRef.current;
      if (canvas && bitmapRef.current && typeof canvas.toBlob === 'function') {
        const cropped = await new Promise<Blob | null>((resolve) => {
          canvas.toBlob(resolve, 'image/jpeg', 0.9);
        });
        if (cropped) {
          uploadBlob = cropped;
        }
      }
      const res = await authService.uploadProfilePhoto(uploadBlob, 'foto.jpg');
      pushToast({ title: 'Foto profil disimpan.', variant: 'success' });
      onSaved(res.photo);
      onClose();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Gagal mengunggah foto profil.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(file)}
      onClose={onClose}
      title="Sesuaikan foto"
      description="Geser foto dengan kursor atau tombol panah untuk mengatur posisinya."
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSaving}>
            Batal
          </Button>
          <Button
            variant="brand"
            isLoading={isSaving}
            disabled={!isReady || Boolean(errorMessage)}
            onClick={() => void handleSave()}
          >
            Simpan foto
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {errorMessage && (
          <Notice variant="danger" role="alert">
            {errorMessage}
          </Notice>
        )}

        <div className="flex justify-center">
          <canvas
            ref={canvasRef}
            width={CANVAS_SIDE}
            height={CANVAS_SIDE}
            tabIndex={0}
            role="img"
            aria-label="Pratinjau foto. Geser dengan tombol panah."
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onKeyDown={handleKeyDown}
            className="aspect-square w-64 cursor-grab touch-none rounded-2xl border border-line-strong bg-sunken shadow-inner active:cursor-grabbing"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor={zoomId} className="font-semibold text-ink">
              Perbesar
            </label>
            <span className="text-ink-muted tabular-nums">{Math.round(zoom * 100)}%</span>
          </div>
          <input
            id={zoomId}
            type="range"
            min={1}
            max={3}
            step={0.02}
            value={zoom}
            disabled={!isReady}
            onChange={(event) => setZoom(Number(event.target.value))}
            className="w-full accent-emerald-600"
          />
        </div>
      </div>
    </Modal>
  );
}
