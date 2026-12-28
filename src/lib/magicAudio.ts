export type MagicSfxKind = 'spark' | 'house' | 'reveal' | 'quest' | 'open';

const SOUND_STORAGE_KEY = 'botusta_magic_sound_v1';

let audioCtx: AudioContext | null = null;

export function getSavedMagicSound(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(SOUND_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function saveMagicSound(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOUND_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent('botusta:magic-sound', { detail: enabled }));
}

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new AudioCtor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  volume: number,
  type: OscillatorType = 'sine',
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime + startOffset);
  gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + startOffset + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startOffset + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + startOffset);
  osc.stop(ctx.currentTime + startOffset + duration + 0.02);
}

export function playMagicSfx(kind: MagicSfxKind): void {
  if (!getSavedMagicSound()) return;
  const ctx = getContext();
  if (!ctx) return;

  try {
    if (kind === 'spark') {
      playTone(ctx, 1174.66, 0, 0.14, 0.022, 'triangle');
      playTone(ctx, 1567.98, 0.03, 0.18, 0.018, 'sine');
    } else if (kind === 'house') {
      playTone(ctx, 523.25, 0, 0.24, 0.03, 'triangle');
      playTone(ctx, 659.25, 0.07, 0.28, 0.028, 'sine');
      playTone(ctx, 783.99, 0.14, 0.34, 0.032, 'sine');
    } else if (kind === 'reveal') {
      playTone(ctx, 392.0, 0, 0.3, 0.032, 'triangle');
      playTone(ctx, 523.25, 0.08, 0.32, 0.03, 'sine');
      playTone(ctx, 659.25, 0.16, 0.36, 0.032, 'sine');
      playTone(ctx, 1046.5, 0.26, 0.55, 0.036, 'sine');
    } else if (kind === 'quest') {
      playTone(ctx, 659.25, 0, 0.18, 0.028, 'triangle');
      playTone(ctx, 987.77, 0.07, 0.26, 0.032, 'sine');
      playTone(ctx, 1318.51, 0.15, 0.42, 0.03, 'sine');
    } else if (kind === 'open') {
      playTone(ctx, 783.99, 0, 0.12, 0.018, 'sine');
      playTone(ctx, 1046.5, 0.04, 0.16, 0.016, 'sine');
    }
  } catch {
    // ignore audio playback restrictions
  }
}
