export interface MagicTrack {
  id: string;
  title: string;
  artist: string;
  subtitle: string;
  url: string;
}

/**
 * User-supplied Harry Potter music box theme — bundled locally in public/assets/aistudio
 * for instant loading and smooth continuous playback.
 */
export const FEATURED_MAGIC_TRACK: MagicTrack = {
  id: 'harry_potter_music_box',
  title: 'Harry Potter (Music Box)',
  artist: 'Your Old Music Box',
  subtitle: 'Sehrli musiqa qutisi · Uzluksiz',
  url: '/assets/aistudio/Your_Old_Music_Box_-_Topic_-_Harry_Potter_e64eb810.mp3',
};

export interface MusicSnapshot {
  playing: boolean;
  loading: boolean;
  waitingForGesture: boolean;
  error: string;
}

class ContinuousMagicMusicEngine {
  private audio: HTMLAudioElement | null = null;
  private playing = false;
  private loading = false;
  private waitingForGesture = false;
  private error = '';
  private listeners = new Set<(snap: MusicSnapshot) => void>();
  private started = false;
  private gestureBound = false;

  constructor() {
    if (typeof window !== 'undefined') {
      this.bindGestureRetry();
      this.attemptAutoStart();
    }
  }

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.audio) {
      const a = new Audio();
      a.preload = 'auto';
      a.loop = true;
      a.volume = 0.58;
      a.src = FEATURED_MAGIC_TRACK.url;

      a.addEventListener('waiting', () => {
        this.loading = true;
        this.emit();
      });
      a.addEventListener('playing', () => {
        this.loading = false;
        this.playing = true;
        this.waitingForGesture = false;
        this.error = '';
        this.emit();
      });
      a.addEventListener('pause', () => {
        // Auto-resume if paused unexpectedly (e.g., transient focus glitch)
        if (!a.ended && this.started) {
          this.playing = false;
          this.emit();
          window.setTimeout(() => {
            if (a.paused && this.started) {
              void a.play().catch(() => {
                this.waitingForGesture = true;
                this.emit();
              });
            }
          }, 800);
        }
      });
      a.addEventListener('error', () => {
        this.loading = false;
        this.playing = false;
        this.error = 'Musiqa yuklanmoqda...';
        this.emit();
        // Gentle retry after brief delay
        window.setTimeout(() => {
          if (this.audio) {
            this.audio.load();
            void this.audio.play().catch(() => {
              this.waitingForGesture = true;
              this.emit();
            });
          }
        }, 4000);
      });

      this.audio = a;
    }
    return this.audio;
  }

  private bindGestureRetry() {
    if (this.gestureBound || typeof window === 'undefined') return;
    this.gestureBound = true;
    const tryResume = () => {
      if (this.playing) return;
      void this.start();
    };
    window.addEventListener('pointerdown', tryResume, { passive: true });
    window.addEventListener('touchstart', tryResume, { passive: true });
    window.addEventListener('keydown', tryResume, { passive: true });
    window.addEventListener('click', tryResume, { passive: true });
  }

  private attemptAutoStart() {
    this.waitingForGesture = true;
    window.setTimeout(() => {
      void this.start();
    }, 350);
  }

  public async start() {
    const a = this.ensureAudio();
    if (!a || this.playing) return;
    this.started = true;
    this.loading = true;
    this.emit();
    try {
      await a.play();
      this.playing = true;
      this.loading = false;
      this.waitingForGesture = false;
      this.error = '';
      this.emit();
    } catch {
      this.loading = false;
      this.playing = false;
      this.waitingForGesture = true;
      this.emit();
    }
  }

  public getSnapshot(): MusicSnapshot {
    return {
      playing: this.playing,
      loading: this.loading,
      waitingForGesture: this.waitingForGesture,
      error: this.error,
    };
  }

  public subscribe(fn: (snap: MusicSnapshot) => void): () => void {
    this.listeners.add(fn);
    fn(this.getSnapshot());
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit() {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }
}

export const magicMusic = new ContinuousMagicMusicEngine();
