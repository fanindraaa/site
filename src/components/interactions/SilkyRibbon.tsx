import { film } from '../../styles/canvasTokens';
import React, { useEffect, useRef } from 'react';

export interface SilkyRibbonProps {
  length?: number;
  width?: number;
  smooth?: number;
  alpha?: number;
  color?: string;
  blendMode?: React.CSSProperties['mixBlendMode'];
  fadeTail?: boolean;
  className?: string;
}

interface Point {
  x: number;
  y: number;
}

export function SilkyRibbon({
  length = 20,
  width = 1,
  smooth = 0.1,
  alpha = 0.55,
  color = film.ribbon,
  blendMode = 'difference',
  fadeTail = false,
  className = '',
}: SilkyRibbonProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!window.matchMedia('(pointer: fine)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const cv = ref.current;
    if (!cv) return;

    const ctx = cv.getContext('2d', { alpha: true });
    if (!ctx) return;

    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let vw = window.innerWidth;
    let vh = window.innerHeight;
    let pts: Point[] = [];
    let mx = -100;
    let my = -100;
    let hx = -100;
    let hy = -100;
    let animId = 0;
    let lastTime = 0;
    let isRunning = false;
    let isInitialized = false;
    let idleCounter = 0;

    const fit = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      vw = window.innerWidth;
      vh = window.innerHeight;
      cv.width = Math.floor(vw * dpr);
      cv.height = Math.floor(vh * dpr);
      cv.style.width = `${vw}px`;
      cv.style.height = `${vh}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const startLoop = () => {
      if (!isRunning) {
        isRunning = true;
        idleCounter = 0;
        lastTime = 0;
        animId = requestAnimationFrame(loop);
      }
    };

    const stopLoop = () => {
      if (isRunning) {
        cancelAnimationFrame(animId);
        isRunning = false;
      }
      ctx.clearRect(0, 0, vw, vh);
    };

    const move = (e: PointerEvent) => {
      mx = e.clientX;
      my = e.clientY;

      // On first cursor interaction, initialize positions at current mouse spot
      // to prevent the ribbon from snapping across the viewport from (0, 0)
      if (!isInitialized) {
        hx = mx;
        hy = my;
        pts = Array.from({ length: 4 }, () => ({ x: hx, y: hy }));
        isInitialized = true;
      }

      startLoop();
    };

    const handleMouseLeave = () => {
      isInitialized = false;
    };

    const handleMouseEnter = (e: MouseEvent) => {
      mx = e.clientX;
      my = e.clientY;
      if (!isInitialized) {
        hx = mx;
        hy = my;
        pts = Array.from({ length: 4 }, () => ({ x: hx, y: hy }));
        isInitialized = true;
      }
      startLoop();
    };

    fit();
    window.addEventListener('resize', fit);
    window.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);
    document.addEventListener('mouseenter', handleMouseEnter);

    const tint = (t: number, a: number) => {
      // If fadeTail is enabled, smoothly dissolve the tail (t = 0) towards 0 alpha
      const effectiveAlpha = fadeTail ? a * Math.max(0, Math.min(1, t)) : a;
      return `rgba(${color}, ${effectiveAlpha})`;
    };

    const loop = (now: number) => {
      const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 1 / 60;
      lastTime = now;
      const factor = 1 - Math.pow(1 - smooth, dt * 60);

      // Frame-rate independent lerp head towards target mouse position
      hx += (mx - hx) * factor;
      hy += (my - hy) * factor;
      pts.push({ x: hx, y: hy });
      if (pts.length > length) pts.shift();

      ctx.clearRect(0, 0, vw, vh);

      if (pts.length >= 4) {
        const left: [number, number][] = [];
        const right: [number, number][] = [];

        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1];
          const b = pts[i];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 1;
          const nx = -dy / d;
          const ny = dx / d;
          const t = i / (pts.length - 1);
          const w = Math.sin(t * Math.PI) * width * 0.5 + t * width * 0.18;
          left.push([b.x + nx * w, b.y + ny * w]);
          right.push([b.x - nx * w, b.y - ny * w]);
        }

        ctx.beginPath();
        ctx.moveTo(left[0][0], left[0][1]);
        for (let i = 1; i < left.length; i++) {
          ctx.lineTo(left[i][0], left[i][1]);
        }
        for (let i = right.length - 1; i >= 0; i--) {
          ctx.lineTo(right[i][0], right[i][1]);
        }
        ctx.closePath();

        const p0 = pts[0];
        const pLast = pts[pts.length - 1];
        const dist = Math.hypot(pLast.x - p0.x, pLast.y - p0.y);

        if (dist > 0.5) {
          const g = ctx.createLinearGradient(p0.x, p0.y, pLast.x, pLast.y);
          g.addColorStop(0, tint(0, alpha));
          g.addColorStop(1, tint(1, alpha));
          ctx.fillStyle = g;
          ctx.fill();
        }
      }

      // Check if cursor is completely motionless and ribbon has fully retracted
      const headDist = Math.hypot(mx - hx, my - hy);
      const isRetracted =
        pts.length > 0 &&
        Math.hypot(pts[pts.length - 1].x - pts[0].x, pts[pts.length - 1].y - pts[0].y) < 0.5;

      if (headDist < 0.2 && isRetracted) {
        idleCounter++;
        // If motionless for 30 consecutive frames, pause loop to save CPU & battery
        if (idleCounter > 30) {
          stopLoop();
          return;
        }
      } else {
        idleCounter = 0;
      }

      animId = requestAnimationFrame(loop);
    };

    return () => {
      window.removeEventListener('resize', fit);
      window.removeEventListener('pointermove', move);
      document.removeEventListener('mouseleave', handleMouseLeave);
      document.removeEventListener('mouseenter', handleMouseEnter);
      if (animId) cancelAnimationFrame(animId);
    };
  }, [length, width, smooth, alpha, color, fadeTail]);

  return (
    <canvas
      ref={ref}
      className={`ribbon pointer-events-none fixed inset-0 z-[99999] h-full w-full select-none ${className}`}
      style={blendMode ? { mixBlendMode: blendMode } : undefined}
      aria-hidden="true"
    />
  );
}

export default SilkyRibbon;
