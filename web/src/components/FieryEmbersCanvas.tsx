import React, { useEffect, useRef } from 'react';

export interface FieryEmbersCanvasProps {
  /** Disables animation loop and renders a static atmospheric glow when true. */
  reducedMotion?: boolean;
  /** Optional additional CSS classes (pointer-events-none is always applied). */
  className?: string;
  /** Particle density multiplier (default 1). */
  intensity?: number;
}

interface Ember {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  wobblePhase: number;
  wobbleSpeed: number;
  wobbleAmp: number;
  flickerPhase: number;
  flickerSpeed: number;
  rgb: readonly [number, number, number];
  coreRgb: readonly [number, number, number];
}

const EMBER_PALETTE: ReadonlyArray<{
  rgb: readonly [number, number, number];
  coreRgb: readonly [number, number, number];
}> = [
  { rgb: [255, 90, 0], coreRgb: [255, 200, 120] },   // Molten SRH orange
  { rgb: [251, 191, 36], coreRgb: [254, 240, 138] }, // Ember gold
  { rgb: [255, 132, 24], coreRgb: [255, 224, 150] }, // Bright amber
  { rgb: [239, 68, 68], coreRgb: [255, 160, 120] },  // Crimson spark
];

function createEmber(width: number, height: number, scatterY: boolean): Ember {
  const palette = EMBER_PALETTE[Math.floor(Math.random() * EMBER_PALETTE.length)];
  const maxLife = 3.4 + Math.random() * 4.4;
  const radius = 1.1 + Math.random() * 2.4;

  return {
    x: Math.random() * Math.max(width, 1),
    y: scatterY
      ? Math.random() * Math.max(height, 1)
      : height + 6 + Math.random() * 36,
    vx: (Math.random() - 0.5) * 14,
    vy: -(24 + Math.random() * 48),
    radius,
    life: scatterY ? Math.random() * maxLife : 0,
    maxLife,
    wobblePhase: Math.random() * Math.PI * 2,
    wobbleSpeed: 1.2 + Math.random() * 2.2,
    wobbleAmp: 8 + Math.random() * 20,
    flickerPhase: Math.random() * Math.PI * 2,
    flickerSpeed: 5 + Math.random() * 8,
    rgb: palette.rgb,
    coreRgb: palette.coreRgb,
  };
}

function resetEmber(ember: Ember, width: number, height: number): void {
  const palette = EMBER_PALETTE[Math.floor(Math.random() * EMBER_PALETTE.length)];
  ember.x = Math.random() * Math.max(width, 1);
  ember.y = height + 6 + Math.random() * 30;
  ember.vx = (Math.random() - 0.5) * 14;
  ember.vy = -(24 + Math.random() * 48);
  ember.radius = 1.1 + Math.random() * 2.4;
  ember.life = 0;
  ember.maxLife = 3.4 + Math.random() * 4.4;
  ember.wobblePhase = Math.random() * Math.PI * 2;
  ember.wobbleSpeed = 1.2 + Math.random() * 2.2;
  ember.wobbleAmp = 8 + Math.random() * 20;
  ember.flickerPhase = Math.random() * Math.PI * 2;
  ember.flickerSpeed = 5 + Math.random() * 8;
  ember.rgb = palette.rgb;
  ember.coreRgb = palette.coreRgb;
}

export const FieryEmbersCanvas: React.FC<FieryEmbersCanvasProps> = ({
  reducedMotion,
  className = '',
  intensity = 1,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isReduced = reducedMotion ?? prefersReduced;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let lastTime = 0;
    let elapsed = 0;

    const clampedIntensity = Math.max(0.2, Math.min(2, intensity));
    const emberCount = Math.round((isReduced ? 22 : 64) * clampedIntensity);
    let embers: Ember[] = [];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width || window.innerWidth));
      height = Math.max(1, Math.floor(rect.height || window.innerHeight));
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (embers.length === 0) {
        embers = Array.from({ length: emberCount }, () =>
          createEmber(width, height, true)
        );
      }
    };

    const drawHeatShimmer = (time: number) => {
      const breathe = isReduced ? 0.5 : 0.5 + 0.5 * Math.sin(time * 0.9);
      const shimmerHeight = Math.max(140, height * 0.36);

      // Bottom molten rise gradient
      const baseGrad = ctx.createLinearGradient(0, height, 0, height - shimmerHeight);
      baseGrad.addColorStop(0, `rgba(255, 90, 0, ${0.16 + breathe * 0.05})`);
      baseGrad.addColorStop(0.35, `rgba(220, 38, 38, ${0.07 + breathe * 0.03})`);
      baseGrad.addColorStop(1, 'rgba(13, 7, 5, 0)');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, height - shimmerHeight, width, shimmerHeight);

      // Subtle off-center radial ember hearth glow
      const hearthX = width * (0.5 + (isReduced ? 0 : Math.sin(time * 0.35) * 0.06));
      const hearthRadius = Math.max(width, height) * 0.48;
      const radial = ctx.createRadialGradient(
        hearthX,
        height * 0.96,
        0,
        hearthX,
        height * 0.96,
        hearthRadius
      );
      radial.addColorStop(0, `rgba(251, 191, 36, ${0.1 + breathe * 0.04})`);
      radial.addColorStop(0.45, 'rgba(255, 90, 0, 0.05)');
      radial.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = radial;
      ctx.fillRect(0, 0, width, height);
    };

    const drawEmbers = (time: number, dt: number) => {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (let i = 0; i < embers.length; i++) {
        const e = embers[i];

        if (!isReduced && dt > 0) {
          e.life += dt;
          if (e.life >= e.maxLife || e.y < -20) {
            resetEmber(e, width, height);
          }

          const sway = Math.sin(time * e.wobbleSpeed + e.wobblePhase) * e.wobbleAmp;
          e.x += (e.vx + sway) * dt;
          e.y += e.vy * dt;

          if (e.x < -12) e.x = width + 12;
          else if (e.x > width + 12) e.x = -12;
        }

        const progress = e.life / e.maxLife;
        const fadeIn = Math.min(1, progress * 5);
        const fadeOut = Math.max(0, 1 - Math.pow(progress, 2.2));
        const flicker = isReduced
          ? 0.85
          : 0.72 + 0.28 * Math.sin(time * e.flickerSpeed + e.flickerPhase);
        const alpha = Math.max(0, Math.min(1, fadeIn * fadeOut * flicker * 0.85));

        if (alpha <= 0.01) continue;

        const [r, g, b] = e.rgb;
        const [cr, cg, cb] = e.coreRgb;
        const haloRadius = e.radius * 3.4;

        // Soft outer glow halo (faster than shadowBlur)
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(alpha * 0.22).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(e.x, e.y, haloRadius, 0, Math.PI * 2);
        ctx.fill();

        // Mid ember body
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(alpha * 0.72).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius * 1.25, 0, Math.PI * 2);
        ctx.fill();

        // Bright hot core
        ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    };

    const renderFrame = (now: number) => {
      if (document.hidden) {
        lastTime = 0;
        rafId = requestAnimationFrame(renderFrame);
        return;
      }

      const dt = lastTime === 0 ? 0.016 : Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      ctx.clearRect(0, 0, width, height);
      drawHeatShimmer(elapsed);
      drawEmbers(elapsed, dt);

      rafId = requestAnimationFrame(renderFrame);
    };

    resize();

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => resize())
        : null;
    if (resizeObserver) {
      resizeObserver.observe(canvas);
    } else {
      window.addEventListener('resize', resize);
    }

    if (isReduced) {
      ctx.clearRect(0, 0, width, height);
      drawHeatShimmer(0);
      drawEmbers(0, 0);
    } else {
      rafId = requestAnimationFrame(renderFrame);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (resizeObserver) {
        resizeObserver.disconnect();
      } else {
        window.removeEventListener('resize', resize);
      }
    };
  }, [reducedMotion, intensity]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    />
  );
};

export default FieryEmbersCanvas;
