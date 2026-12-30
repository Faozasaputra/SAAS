import { usePreferencesStore } from '@/stores/preferencesStore';
import type { AlertPriority } from '@/types/domain';

let sharedAudioCtx: AudioContext | null = null;
let pendingAlarm: { priority: AlertPriority; queuedAt: number } | null = null;
let unlockListenersInstalled = false;

/**
 * Maksimum usia antrean audio tertunda (4 detik) agar klik pengguna beberapa menit kemudian
 * tidak memicu bunyi mengejutkan tanpa konteks visual.
 */
const MAX_PENDING_AUDIO_AGE_MS = 4000;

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
    if (pendingAlarm && sharedAudioCtx.state === 'running') {
      const next = pendingAlarm;
      pendingAlarm = null;
      if (Date.now() - next.queuedAt <= MAX_PENDING_AUDIO_AGE_MS) {
        playAlarmBeep(next.priority);
      }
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
 * Memainkan chime harmonik hangat (gelombang sine + low-pass filter lembut < 1 detik)
 * untuk notifikasi penting, nyaman bagi penggunaan jangka panjang di ruang akademik.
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
    pendingAlarm = { priority, queuedAt: Date.now() };
    return false;
  }

  // Interval musikal hangat: C5 -> G5 untuk warning; D5 -> A4 -> D5 untuk critical
  const tones = priority === 'critical' ? [587.33, 440, 587.33] : [523.25, 783.99];
  tones.forEach((frequency, index) => {
    if (!sharedAudioCtx) return;
    const oscillator = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();
    const start = sharedAudioCtx.currentTime + index * 0.19;

    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.12, start + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);

    if (typeof sharedAudioCtx.createBiquadFilter === 'function') {
      const filter = sharedAudioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1650;
      oscillator.connect(filter).connect(gain).connect(sharedAudioCtx.destination);
    } else {
      oscillator.connect(gain).connect(sharedAudioCtx.destination);
    }

    oscillator.start(start);
    oscillator.stop(start + 0.3);
  });

  return true;
}
