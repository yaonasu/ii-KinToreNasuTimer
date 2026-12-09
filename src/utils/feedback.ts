export const VIBE_DURATION_MS = 200;
export const SET_COMPLETE_VIBE_DURATION_MS = 600;
export const SET_COMPLETE_TONE_DURATION_MS = 600;

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function unlockAudioContext(): void {
  getAudioContext();
}

export type VibrationSource = 'timer' | 'alarm' | 'test';

let activeVibrationOwner: 'alarm' | null = null;

function stopNativeVibrate(): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(0);
    } catch {
      // Ignore vibration stop errors
    }
  }
}

export function isAlarmVibrationLocked(): boolean {
  return activeVibrationOwner === 'alarm';
}

export function acquireAlarmVibration(): void {
  activeVibrationOwner = 'alarm';
}

export function releaseAlarmVibration(): void {
  if (activeVibrationOwner !== 'alarm') return;
  activeVibrationOwner = null;
  stopNativeVibrate();
}

export function triggerVibrate(
  durationMs: number | number[] = VIBE_DURATION_MS,
  source: VibrationSource = 'timer',
): boolean {
  if (source !== 'alarm' && activeVibrationOwner === 'alarm') {
    return false;
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      return navigator.vibrate(durationMs);
    } catch {
      return false;
    }
  }
  return false;
}

export function playVibeTone(durationMs: number = VIBE_DURATION_MS, isSetEnd: boolean = false): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const durationSec = durationMs / 1000;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(isSetEnd ? 880 : 587.33, now);
    if (isSetEnd) {
      osc.frequency.exponentialRampToValueAtTime(1046.5, now + durationSec * 0.6);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {
    // Ignore audio context errors on restricted devices
  }
}

export async function compressImageToDataUrl(
  file: File,
  maxDimension: number = 1600,
  quality: number = 0.84,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('画像の読み込みに失敗しました'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('画像のデコードに失敗しました'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
