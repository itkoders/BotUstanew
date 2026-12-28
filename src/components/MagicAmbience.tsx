import { useEffect, useRef, useState } from 'react';
import { getSavedMagicFx } from '../lib/houseTheme';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  kind: 'ember' | 'trail' | 'burst' | 'star';
  phase: number;
}

const HOUSE_COLORS: Record<string, string[]> = {
  gryffindor: ['#FBE6A2', '#D4AF37', '#E0606C', '#FFF5D1'],
  slytherin: ['#A7F3D0', '#48B588', '#CBD5E1', '#6EE7B7'],
  ravenclaw: ['#BFDBFE', '#6CA2EC', '#E2BA50', '#93C5FD'],
  hufflepuff: ['#FEF08A', '#F0BC42', '#D4AF37', '#FFF8DD'],
};

function getPalette(): string[] {
  if (typeof document === 'undefined') return HOUSE_COLORS.gryffindor;
  const house = document.documentElement.dataset.house || 'gryffindor';
  return HOUSE_COLORS[house] || HOUSE_COLORS.gryffindor;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function MagicAmbience() {
  const [enabled, setEnabled] = useState<boolean>(() => getSavedMagicFx());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const onToggle = (event: Event) => {
      const custom = event as CustomEvent<boolean>;
      if (typeof custom.detail === 'boolean') {
        setEnabled(custom.detail);
      } else {
        setEnabled(getSavedMagicFx());
      }
    };
    window.addEventListener('botusta:magic-fx', onToggle);
    return () => window.removeEventListener('botusta:magic-fx', onToggle);
  }, []);

  useEffect(() => {
    if (!enabled || prefersReducedMotion()) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const particles: Particle[] = [];
    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let lastTrailTime = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const seedAmbient = () => {
      const palette = getPalette();
      const emberCount = width >= 768 ? 20 : 8;
      const starCount = width >= 768 ? 16 : 6;
      for (let i = 0; i < emberCount; i += 1) {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.25,
          vy: -(0.22 + Math.random() * 0.42),
          size: 1.4 + Math.random() * 2.2,
          life: Math.random() * 260,
          maxLife: 240 + Math.random() * 220,
          color: palette[i % palette.length],
          kind: 'ember',
          phase: Math.random() * Math.PI * 2,
        });
      }
      for (let i = 0; i < starCount; i += 1) {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height * 0.65,
          vx: 0,
          vy: 0,
          size: 1.2 + Math.random() * 1.4,
          life: Math.random() * 200,
          maxLife: 180 + Math.random() * 180,
          color: palette[0],
          kind: 'star',
          phase: Math.random() * Math.PI * 2,
        });
      }
    };

    const spawnBurst = (cx: number, cy: number, count = 14) => {
      const palette = getPalette();
      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const speed = 1.4 + Math.random() * 3.1;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 1.8 + Math.random() * 2.4,
          life: 0,
          maxLife: 32 + Math.random() * 22,
          color: palette[Math.floor(Math.random() * palette.length)],
          kind: 'burst',
          phase: 0,
        });
      }
      if (particles.length > 160) {
        particles.splice(0, particles.length - 160);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const now = performance.now();
      if (now - lastTrailTime < 28) return;
      lastTrailTime = now;
      const palette = getPalette();
      particles.push({
        x: e.clientX + (Math.random() - 0.5) * 6,
        y: e.clientY + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 0.55,
        vy: -0.45 - Math.random() * 0.55,
        size: 1.3 + Math.random() * 1.9,
        life: 0,
        maxLife: 28 + Math.random() * 18,
        color: palette[Math.floor(Math.random() * palette.length)],
        kind: 'trail',
        phase: 0,
      });
    };

    const onPointerDown = (e: PointerEvent) => {
      spawnBurst(e.clientX, e.clientY, e.pointerType === 'mouse' ? 14 : 10);
    };

    const onCustomBurst = (e: Event) => {
      const detail = (e as CustomEvent<{ x?: number; y?: number; count?: number }>).detail;
      spawnBurst(detail?.x ?? width * 0.5, detail?.y ?? height * 0.35, detail?.count ?? 28);
    };

    resize();
    seedAmbient();

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('botusta:spell-burst', onCustomBurst);

    const tick = () => {
      ctx.clearRect(0, 0, width, height);
      const isDark = document.documentElement.classList.contains('dark');
      const alphaScale = isDark ? 1 : 0.55;

      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.life += 1;

        if (p.kind === 'ember') {
          p.x += p.vx + Math.sin((p.life + p.phase * 20) * 0.025) * 0.25;
          p.y += p.vy;
          if (p.y < -16 || p.life >= p.maxLife) {
            p.x = Math.random() * width;
            p.y = height + 10 + Math.random() * 30;
            p.life = 0;
            p.color = getPalette()[Math.floor(Math.random() * 4)];
          }
          const t = p.life / p.maxLife;
          const alpha = Math.sin(t * Math.PI) * 0.55 * alphaScale;
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'star') {
          const twinkle = 0.18 + 0.52 * (0.5 + 0.5 * Math.sin(p.life * 0.045 + p.phase));
          ctx.globalAlpha = twinkle * (isDark ? 0.85 : 0.25);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - p.size * 2.1);
          ctx.lineTo(p.x + p.size * 0.55, p.y - p.size * 0.55);
          ctx.lineTo(p.x + p.size * 2.1, p.y);
          ctx.lineTo(p.x + p.size * 0.55, p.y + p.size * 0.55);
          ctx.lineTo(p.x, p.y + p.size * 2.1);
          ctx.lineTo(p.x - p.size * 0.55, p.y + p.size * 0.55);
          ctx.lineTo(p.x - p.size * 2.1, p.y);
          ctx.lineTo(p.x - p.size * 0.55, p.y - p.size * 0.55);
          ctx.closePath();
          ctx.fill();
        } else {
          p.x += p.vx;
          p.y += p.vy;
          if (p.kind === 'burst') {
            p.vx *= 0.94;
            p.vy = p.vy * 0.94 + 0.035;
          }
          if (p.life >= p.maxLife) {
            particles.splice(i, 1);
            continue;
          }
          const t = 1 - p.life / p.maxLife;
          ctx.globalAlpha = t * 0.85 * alphaScale;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.5, p.size * t), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('botusta:spell-burst', onCustomBurst);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-[15]"
    />
  );
}

export function triggerSpellBurst(x?: number, y?: number, count = 26): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('botusta:spell-burst', { detail: { x, y, count } }));
}
