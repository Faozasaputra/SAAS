import { usePreferencesStore } from '@/stores/preferencesStore';
import type { AlertPriority } from '@/types/domain';

let sharedAudioCtx: AudioContext | null = null;
let pendingPriority: AlertPriority | null = null;
let unlockListenersInstalled = false;

function getAudioContextClass(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return Ctor ?? null;
}

async function tryUnlockAudio(): Promise<void> {
  if (!usePreferencesStore.getState().sound) return;
  const Ctor = getAudioContextClass();
  if (!Ctor) return;
  try {
    sharedAudioCtx ??= new Ctor();
    if (sharedAudioCtx.state === 'suspended') {
      await sharedAudioCtx.resume();
    }
    if (pendingPriority && sharedAudioCtx.state === 'running') {
      const next = pendingPriority;
      pendingPriority = null;
      playAlarmBeep(next);
    }
  } catch {
    // Browser masih menahan pemutaran audio sebelum interaksi langsung.
  }
}

export function ensureAudioUnlockListeners(): void {
  if (unlockListenersInstalled || typeof document === 'undefined') return;
  unlockListenersInstalled = true;
  const handler = () => {
    void tryUnlockAudio();
  };
  document.addEventListener('pointerdown', handler, { passive: true });
  document.addEventListener('keydown', handler, { passive: true });
}

/**
 * Memainkan dua atau tiga nada segitiga singkat (< 1 detik) untuk notifikasi penting,
 * mereplikasi fungsi beep() pada core/notify.js.
 */
export function playAlarmBeep(priority: AlertPriority = 'warning'): boolean {
  if (!usePreferencesStore.getState().sound) return false;
  ensureAudioUnlockListeners();

  const Ctor = getAudioContextClass();
  if (!Ctor) return false;

  try {
    sharedAudioCtx ??= new Ctor();
  } catch {
    return false;
  }

  if (sharedAudioCtx.state !== 'running') {
    pendingPriority = priority;
    return false;
  }

  const tones = priority === 'critical' ? [784, 622, 784] : [659, 880];
  tones.forEach((frequency, index) => {
    if (!sharedAudioCtx) return;
    const oscillator = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();
    const start = sharedAudioCtx.currentTime + index * 0.2;

    oscillator.type = 'triangle';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.16, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);
    oscillator.connect(gain).connect(sharedAudioCtx.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.25);
  });

  return true;
}
