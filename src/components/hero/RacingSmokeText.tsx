import React, { useCallback, useEffect, useId, useRef, useState } from 'react';

interface RacingSmokeTextProps {
  children: React.ReactNode;
}

interface SparkLine {
  x: number;
  y: number;
  length: number;
  vx: number;
  vy: number;
  lineWidth: number;
  age: number;
  life: number;
  alpha: number;
  variant: 'accent' | 'bright' | 'ember' | 'ink';
  angled: boolean;
}

const CANVAS_PAD_LEFT = 160;
const CANVAS_PAD_TOP = 32;
const CANVAS_PAD_RIGHT = 28;
const CANVAS_PAD_BOTTOM = 24;

/**
 * Renders an upright phrase that surges forward on hover/launch with
 * directional horizontal motion blur, RGB chromatic aberration, and
 * a crisp trailing stream of racing spark lines.
 */
export const RacingSmokeText: React.FC<RacingSmokeTextProps> = ({ children }) => {
  const rawId = useId();
  const filterId = `racing-blur-${rawId.replace(/:/g, '')}`;

  const wrapperRef = useRef<HTMLSpanElement | null>(null);
  const textRef = useRef<HTMLSpanElement | null>(null);
  const redGhostRef = useRef<HTMLSpanElement | null>(null);
  const cyanGhostRef = useRef<HTMLSpanElement | null>(null);
  const blurNodeRef = useRef<SVGFEGaussianBlurElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const sparksRef = useRef<SparkLine[]>([]);
  const rafRef = useRef<number | null>(null);
  const isHoveredRef = useRef(false);
  const lastEmitTimeRef = useRef(0);
  const reducedMotionRef = useRef(false);
  const blurStateRef = useRef({ current: 0, target: 0, aberration: 0, targetAberration: 0 });

  const [isRacing, setIsRacing] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const syncCanvasSize = useCallback(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return null;

    const w = wrapper.offsetWidth + CANVAS_PAD_LEFT + CANVAS_PAD_RIGHT;
    const h = wrapper.offsetHeight + CANVAS_PAD_TOP + CANVAS_PAD_BOTTOM;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    }

    return {
      dpr,
      width: w,
      height: h,
      textWidth: wrapper.offsetWidth,
      textHeight: wrapper.offsetHeight,
    };
  }, []);

  const spawnSpark = useCallback((textWidth: number, textHeight: number, burst = false) => {
    const angled = Math.random() < 0.38;
    const spreadX = burst ? textWidth * 0.42 : textWidth * 0.22;
    const x = CANVAS_PAD_LEFT + Math.random() * Math.max(20, spreadX) - 4;
    const y = CANVAS_PAD_TOP + textHeight * (0.14 + Math.random() * 0.74);

    const speed = burst ? 6.2 + Math.random() * 4.8 : 5.2 + Math.random() * 4.0;
    const roll = Math.random();
    const variant: SparkLine['variant'] =
      roll < 0.48 ? 'accent' : roll < 0.74 ? 'bright' : roll < 0.88 ? 'ember' : 'ink';

    sparksRef.current.push({
      x,
      y,
      length: angled ? 20 + Math.random() * 24 : 38 + Math.random() * 56,
      vx: -speed,
      vy: angled ? (Math.random() - 0.5) * 2.6 : 0,
      lineWidth: angled ? 1.7 + Math.random() * 0.8 : 1.8 + Math.random() * 0.9,
      age: 0,
      life: burst ? 24 + Math.random() * 14 : 20 + Math.random() * 12,
      alpha: burst ? 0.85 + Math.random() * 0.15 : 0.72 + Math.random() * 0.24,
      variant,
      angled,
    });
  }, []);

  const startLoop = useCallback(() => {
    if (rafRef.current !== null || reducedMotionRef.current) return;

    const tick = (now: number) => {
      const canvas = canvasRef.current;
      const metrics = syncCanvasSize();
      if (!canvas || !metrics) {
        rafRef.current = null;
        return;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafRef.current = null;
        return;
      }

      const optics = blurStateRef.current;
      optics.target = isHoveredRef.current ? 1.15 : 0;
      optics.targetAberration = isHoveredRef.current ? 2.1 : 0;
      optics.current += (optics.target - optics.current) * 0.16;
      optics.aberration += (optics.targetAberration - optics.aberration) * 0.18;

      if (Math.abs(optics.current) < 0.02 && optics.target === 0) optics.current = 0;
      if (Math.abs(optics.aberration) < 0.02 && optics.targetAberration === 0) {
        optics.aberration = 0;
      }

      if (blurNodeRef.current) {
        blurNodeRef.current.setAttribute('stdDeviation', `${optics.current.toFixed(2)} 0`);
      }

      const textEl = textRef.current;
      if (textEl) {
        textEl.style.filter = optics.current > 0.03 ? `url(#${filterId})` : 'none';
      }

      const redGhost = redGhostRef.current;
      const cyanGhost = cyanGhostRef.current;
      if (redGhost && cyanGhost) {
        if (optics.aberration > 0.03) {
          const jitter = isHoveredRef.current ? Math.sin(now * 0.028) * 0.45 : 0;
          const shift = optics.aberration + jitter;
          const ghostOpacity = Math.min(0.62, optics.aberration * 0.16);
          const xBase = isHoveredRef.current ? 7 : 0;

          redGhost.style.opacity = ghostOpacity.toFixed(3);
          redGhost.style.transform = `translateX(${(xBase + shift).toFixed(2)}px)`;
          cyanGhost.style.opacity = ghostOpacity.toFixed(3);
          cyanGhost.style.transform = `translateX(${(xBase - shift * 1.15).toFixed(2)}px)`;
        } else {
          redGhost.style.opacity = '0';
          cyanGhost.style.opacity = '0';
        }
      }

      if (isHoveredRef.current && now - lastEmitTimeRef.current > 24) {
        lastEmitTimeRef.current = now;
        spawnSpark(metrics.textWidth, metrics.textHeight, false);
        spawnSpark(metrics.textWidth, metrics.textHeight, false);
        if (Math.random() < 0.6) {
          spawnSpark(metrics.textWidth, metrics.textHeight, false);
        }
      }

      ctx.save();
      ctx.setTransform(metrics.dpr, 0, 0, metrics.dpr, 0, 0);
      ctx.clearRect(0, 0, metrics.width, metrics.height);

      const nextSparks: SparkLine[] = [];
      for (const spark of sparksRef.current) {
        spark.age += 1;
        if (spark.age >= spark.life) continue;

        const progress = spark.age / spark.life;
        spark.x += spark.vx;
        spark.y += spark.vy;
        spark.vx *= 0.955;
        if (spark.angled) {
          spark.vy *= 0.96;
        }

        const alpha = spark.alpha * Math.pow(1 - progress, 1.05);
        if (alpha > 0.01) {
          const tailScale = spark.length / Math.max(1, Math.hypot(spark.vx, spark.vy));
          const tailX = spark.x - spark.vx * tailScale;
          const tailY = spark.y - spark.vy * tailScale;

          const grad = ctx.createLinearGradient(tailX, tailY, spark.x, spark.y);
          if (spark.variant === 'accent') {
            grad.addColorStop(0, 'rgba(36, 91, 255, 0)');
            grad.addColorStop(0.55, `rgba(36, 91, 255, ${alpha * 0.85})`);
            grad.addColorStop(1, `rgba(82, 128, 255, ${alpha})`);
          } else if (spark.variant === 'bright') {
            grad.addColorStop(0, 'rgba(82, 128, 255, 0)');
            grad.addColorStop(0.6, `rgba(82, 128, 255, ${alpha * 0.85})`);
            grad.addColorStop(1, `rgba(36, 91, 255, ${alpha})`);
          } else if (spark.variant === 'ember') {
            grad.addColorStop(0, 'rgba(255, 108, 40, 0)');
            grad.addColorStop(0.6, `rgba(255, 108, 40, ${alpha * 0.78})`);
            grad.addColorStop(1, `rgba(255, 148, 66, ${alpha})`);
          } else {
            grad.addColorStop(0, 'rgba(17, 17, 20, 0)');
            grad.addColorStop(0.55, `rgba(17, 17, 20, ${alpha * 0.65})`);
            grad.addColorStop(1, `rgba(17, 17, 20, ${alpha * 0.9})`);
          }

          ctx.strokeStyle = grad;
          ctx.lineWidth = spark.lineWidth;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(spark.x, spark.y);
          ctx.stroke();

          ctx.fillStyle =
            spark.variant === 'ink'
              ? `rgba(17, 17, 20, ${alpha * 0.95})`
              : spark.variant === 'ember'
                ? `rgba(255, 138, 60, ${alpha})`
                : `rgba(82, 128, 255, ${alpha})`;
          ctx.beginPath();
          ctx.arc(spark.x, spark.y, spark.lineWidth * 0.8, 0, Math.PI * 2);
          ctx.fill();
        }

        nextSparks.push(spark);
      }
      sparksRef.current = nextSparks;

      ctx.restore();

      const opticsActive = optics.current > 0.02 || optics.aberration > 0.02;
      if (isHoveredRef.current || sparksRef.current.length > 0 || opticsActive) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [filterId, spawnSpark, syncCanvasSize]);

  const triggerLaunch = useCallback(
    (sustainHover = false) => {
      if (reducedMotionRef.current) return;

      blurStateRef.current.current = 4.2;
      blurStateRef.current.aberration = 4.5;

      const metrics = syncCanvasSize();
      if (metrics) {
        for (let i = 0; i < 22; i += 1) {
          spawnSpark(metrics.textWidth, metrics.textHeight, true);
        }
        startLoop();
      }

      const textEl = textRef.current;
      if (textEl) {
        textEl.animate(
          [
            { transform: 'translateX(0px)' },
            { transform: 'translateX(-2px)', offset: 0.14 },
            { transform: 'translateX(11px)', offset: 0.42 },
            { transform: sustainHover ? 'translateX(7px)' : 'translateX(0px)' },
          ],
          {
            duration: 360,
            easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
          }
        );
      }
    },
    [spawnSpark, startLoop, syncCanvasSize]
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = mediaQuery.matches;
    setReducedMotion(mediaQuery.matches);

    const handleMotionChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
      setReducedMotion(e.matches);
      if (e.matches && rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
        sparksRef.current = [];
        blurStateRef.current = { current: 0, target: 0, aberration: 0, targetAberration: 0 };
        if (textRef.current) textRef.current.style.filter = 'none';
        if (redGhostRef.current) redGhostRef.current.style.opacity = '0';
        if (cyanGhostRef.current) cyanGhostRef.current.style.opacity = '0';
      }
    };

    mediaQuery.addEventListener('change', handleMotionChange);

    // The hero entrance is opt-in: an inline head script adds `.home-enter`
    // for the first visit in a tab (or a hard reload). The racing burst is the
    // last beat of that entrance, fired by the final line's rise finishing.
    const revealBlock = wrapperRef.current?.closest<HTMLElement>('.hero-reveal-block');
    const riseAnimation = revealBlock
      ?.getAnimations()
      .find(
        (animation) =>
          (animation as CSSAnimation).animationName === 'heroLineRise'
      );

    let entranceTimer: number | undefined;
    const fireEntrance = () => {
      if (!reducedMotionRef.current && !isHoveredRef.current) {
        triggerLaunch(false);
      }
    };

    if (
      document.documentElement.classList.contains('home-enter') &&
      revealBlock
    ) {
      if (riseAnimation && riseAnimation.playState !== 'finished') {
        riseAnimation.addEventListener('finish', fireEntrance, { once: true });
      } else if (!riseAnimation) {
        // Stylesheet applied late (slow hydration): fall back to the line's end.
        entranceTimer = window.setTimeout(fireEntrance, 1100);
      }
    }

    return () => {
      mediaQuery.removeEventListener('change', handleMotionChange);
      riseAnimation?.removeEventListener('finish', fireEntrance);
      if (entranceTimer !== undefined) {
        window.clearTimeout(entranceTimer);
      }
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [triggerLaunch]);

  const handlePointerEnter = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (e.pointerType === 'touch') return;
    isHoveredRef.current = true;
    setIsRacing(true);
    triggerLaunch(true);
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (e.pointerType === 'touch') return;
    isHoveredRef.current = false;
    setIsRacing(false);
    startLoop();
  };

  const handleFocus = () => {
    isHoveredRef.current = true;
    setIsRacing(true);
    triggerLaunch(true);
  };

  const handleBlur = () => {
    isHoveredRef.current = false;
    setIsRacing(false);
    startLoop();
  };

  const handleClick = () => {
    triggerLaunch(isHoveredRef.current);
  };

  return (
    <span
      ref={wrapperRef}
      className="relative inline-block align-baseline cursor-default outline-none z-10"
      tabIndex={0}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onClick={handleClick}
    >
      {/* Horizontal directional motion-blur SVG filter */}
      <svg aria-hidden="true" className="absolute w-0 h-0 overflow-hidden pointer-events-none">
        <defs>
          <filter id={filterId} x="-15%" y="-10%" width="130%" height="120%">
            <feGaussianBlur ref={blurNodeRef} in="SourceGraphic" stdDeviation="0 0" />
          </filter>
        </defs>
      </svg>

      {/* Racing spark lines canvas rendered behind the text */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute z-0"
        style={{
          left: -CANVAS_PAD_LEFT,
          top: -CANVAS_PAD_TOP,
        }}
      />

      {/* RGB chromatic aberration channels (red/coral lead + cyan/blue trail) */}
      <span
        ref={redGhostRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 font-semibold text-[#FF2E54] opacity-0 blur-[0.8px] mix-blend-multiply select-none"
      >
        {children}
      </span>
      <span
        ref={cyanGhostRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 font-semibold text-[#0099FF] opacity-0 blur-[1px] mix-blend-multiply select-none"
      >
        {children}
      </span>

      {/* Primary foreground text */}
      <span
        ref={textRef}
        className="relative z-10 inline-block font-semibold text-[var(--text-emphasis)]"
        style={{
          transform: reducedMotion
            ? 'none'
            : isRacing
              ? 'translateX(7px)'
              : 'translateX(0px)',
          transition: 'transform 220ms var(--ease-out), color 180ms var(--ease-out)',
        }}
      >
        {children}
      </span>

      {/* Quiet resting underline that disappears on hover when the trail starts */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 right-0 bottom-[0.06em] z-10 border-b border-dashed border-black/25"
        style={{
          opacity: isRacing ? 0 : 1,
          transition: 'opacity 140ms var(--ease-out)',
        }}
      />
    </span>
  );
};
