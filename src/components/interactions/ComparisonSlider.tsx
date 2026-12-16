import React, { useEffect, useId, useRef, useState } from 'react';
import { resolveMaxWidth, type MaxWidthProp } from '../../utils/media';

export type ComparisonEffectSide = 'trailing' | 'left' | 'right' | 'both';
export type ComparisonMaxWidth = MaxWidthProp;

function resolveSliderMaxWidth(maxWidth: ComparisonMaxWidth): {
  className: string;
  maxWidth?: string;
} {
  const resolved = resolveMaxWidth(maxWidth);
  return {
    className: resolved.className,
    maxWidth: resolved.maxWidth,
  };
}

type ComparisonImage = Pick<React.ImgHTMLAttributes<HTMLImageElement>, 'width' | 'height' | 'sizes'> & {
  srcset?: string;
};

export interface ComparisonSliderProps {
  before?: React.ReactNode;
  after?: React.ReactNode;
  beforeSrc?: string;
  beforeImage?: ComparisonImage;
  beforeAlt?: string;
  afterSrc?: string;
  afterImage?: ComparisonImage;
  afterAlt?: string;
  defaultPosition?: number;
  onPositionChange?: (percent: number) => void;
  inertia?: number;
  bend?: number;
  motionBlur?: number;
  aberration?: number;
  effectSide?: ComparisonEffectSide;
  beforeLabel?: string;
  afterLabel?: string;
  showLabels?: boolean;
  aspect?: string;
  maxWidth?: ComparisonMaxWidth;
  ariaLabel?: string;
  className?: string;
}

const CURVE_SAMPLES = 24;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function buildRightClipPolygon(
  xEdgePx: number,
  ctrlXPx: number,
  width: number,
  height: number
): string {
  if (width <= 0 || height <= 0) {
    return 'polygon(50% 0%, 50% 100%, 100% 100%, 100% 0%)';
  }

  const points: string[] = [];
  for (let i = 0; i <= CURVE_SAMPLES; i++) {
    const t = i / CURVE_SAMPLES;
    const xPx = clamp(xEdgePx + 2 * t * (1 - t) * (ctrlXPx - xEdgePx), 0, width);
    const xPct = (xPx / width) * 100;
    const yPct = t * 100;
    points.push(`${xPct.toFixed(3)}% ${yPct.toFixed(2)}%`);
  }
  points.push('100% 100%', '100% 0%');
  return `polygon(${points.join(', ')})`;
}

interface FilterDefsProps {
  id: string;
  blurRef: React.RefObject<SVGFEGaussianBlurElement | null>;
  redOffsetRef: React.RefObject<SVGFEOffsetElement | null>;
  blueOffsetRef: React.RefObject<SVGFEOffsetElement | null>;
}

const MotionAberrationFilter: React.FC<FilterDefsProps> = ({
  id,
  blurRef,
  redOffsetRef,
  blueOffsetRef,
}) => (
  <filter
    id={id}
    x="0%"
    y="0%"
    width="100%"
    height="100%"
    colorInterpolationFilters="sRGB"
  >
    {/* Split RGB channels from crisp SourceGraphic first to avoid edge alpha mismatch */}
    <feColorMatrix
      in="SourceGraphic"
      type="matrix"
      values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
      result="red"
    />
    <feColorMatrix
      in="SourceGraphic"
      type="matrix"
      values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
      result="green"
    />
    <feColorMatrix
      in="SourceGraphic"
      type="matrix"
      values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
      result="blue"
    />
    <feOffset ref={redOffsetRef} in="red" dx="0" dy="0" result="redShifted" />
    <feOffset ref={blueOffsetRef} in="blue" dx="0" dy="0" result="blueShifted" />
    <feMerge result="redSafe">
      <feMergeNode in="red" />
      <feMergeNode in="redShifted" />
    </feMerge>
    <feMerge result="blueSafe">
      <feMergeNode in="blue" />
      <feMergeNode in="blueShifted" />
    </feMerge>
    <feBlend in="redSafe" in2="green" mode="screen" result="rg" />
    <feBlend in="rg" in2="blueSafe" mode="screen" result="aberrated" />
    <feGaussianBlur
      ref={blurRef}
      in="aberrated"
      stdDeviation="0 0"
      edgeMode="duplicate"
    />
  </filter>
);

export const ComparisonSlider: React.FC<ComparisonSliderProps> = ({
  before,
  after,
  beforeSrc,
  beforeImage,
  beforeAlt = 'Before comparison',
  afterSrc,
  afterImage,
  afterAlt = 'After comparison',
  defaultPosition = 50,
  onPositionChange,
  inertia = 0.65,
  bend = 1,
  motionBlur = 1,
  aberration = 1,
  effectSide = 'trailing',
  beforeLabel,
  afterLabel,
  showLabels = false,
  aspect,
  maxWidth = 'full',
  ariaLabel = 'Before and after comparison slider',
  className = '',
}) => {
  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const leftFilterId = `cmp-blur-ab-left-${safeId}`;
  const rightFilterId = `cmp-blur-ab-right-${safeId}`;

  const initialRatio = clamp(defaultPosition, 0, 100) / 100;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const beforeImgRef = useRef<HTMLImageElement | null>(null);
  const rightClipRef = useRef<HTMLDivElement | null>(null);
  const leftFilterWrapperRef = useRef<HTMLDivElement | null>(null);
  const rightFilterWrapperRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dividerShadowPathRef = useRef<SVGPathElement | null>(null);
  const dividerPathRef = useRef<SVGPathElement | null>(null);
  const handleRef = useRef<HTMLDivElement | null>(null);

  const leftBlurNodeRef = useRef<SVGFEGaussianBlurElement | null>(null);
  const leftRedOffsetRef = useRef<SVGFEOffsetElement | null>(null);
  const leftBlueOffsetRef = useRef<SVGFEOffsetElement | null>(null);

  const rightBlurNodeRef = useRef<SVGFEGaussianBlurElement | null>(null);
  const rightRedOffsetRef = useRef<SVGFEOffsetElement | null>(null);
  const rightBlueOffsetRef = useRef<SVGFEOffsetElement | null>(null);

  const [isDraggingUI, setIsDraggingUI] = useState(false);
  const [ariaValueNow, setAriaValueNow] = useState(() => Math.round(initialRatio * 100));
  const [naturalAspect, setNaturalAspect] = useState<string | null>(null);

  const propsRef = useRef({
    inertia,
    bend,
    motionBlur,
    aberration,
    effectSide,
    onPositionChange,
  });
  propsRef.current = {
    inertia,
    bend,
    motionBlur,
    aberration,
    effectSide,
    onPositionChange,
  };

  const simRef = useRef({
    width: 0,
    height: 0,
    targetX: initialRatio,
    currentX: initialRatio,
    vx: 0,
    bendPx: 0,
    vBend: 0,
    leftTrail: 0,
    rightTrail: 0,
    isDragging: false,
    activePointerId: null as number | null,
    lastPointerRatio: initialRatio,
    lastPointerTime: 0,
    pointerVx: 0,
    lastFrameTime: 0,
    rafId: null as number | null,
    reducedMotion: false,
    leftFilterActive: false,
    rightFilterActive: false,
    lastAriaPercent: Math.round(initialRatio * 100),
  });

  const applyFilterValues = (
    side: 'left' | 'right',
    trail: number,
    blurMult: number,
    aberrationMult: number
  ) => {
    const isLeft = side === 'left';
    const wrapper = isLeft ? leftFilterWrapperRef.current : rightFilterWrapperRef.current;
    const blurNode = isLeft ? leftBlurNodeRef.current : rightBlurNodeRef.current;
    const redOffset = isLeft ? leftRedOffsetRef.current : rightRedOffsetRef.current;
    const blueOffset = isLeft ? leftBlueOffsetRef.current : rightBlueOffsetRef.current;
    const filterId = isLeft ? leftFilterId : rightFilterId;

    if (!wrapper) return;

    const blurX = trail * 9.5 * blurMult;
    const shiftDx = trail * 5.5 * aberrationMult;

    if (blurX < 0.08 && shiftDx < 0.08) {
      if (isLeft ? simRef.current.leftFilterActive : simRef.current.rightFilterActive) {
        wrapper.style.filter = 'none';
        wrapper.style.willChange = 'auto';
        if (isLeft) simRef.current.leftFilterActive = false;
        else simRef.current.rightFilterActive = false;
      }
      return;
    }

    if (!(isLeft ? simRef.current.leftFilterActive : simRef.current.rightFilterActive)) {
      wrapper.style.willChange = 'filter';
      wrapper.style.filter = `url(#${filterId})`;
      if (isLeft) simRef.current.leftFilterActive = true;
      else simRef.current.rightFilterActive = true;
    }

    if (blurNode) {
      blurNode.setAttribute('stdDeviation', `${blurX.toFixed(2)} 0`);
    }
    if (redOffset) {
      redOffset.setAttribute('dx', (-shiftDx).toFixed(2));
    }
    if (blueOffset) {
      blueOffset.setAttribute('dx', shiftDx.toFixed(2));
    }
  };

  const renderVisuals = () => {
    const s = simRef.current;
    const w = s.width;
    const h = s.height;
    if (w <= 0 || h <= 0) return;

    const xEdgePx = clamp(s.currentX * w, 0, w);
    const ctrlXPx = xEdgePx + 2 * s.bendPx;
    const xApexPx = clamp(xEdgePx + s.bendPx, 0, w);

    if (rightClipRef.current) {
      rightClipRef.current.style.clipPath = buildRightClipPolygon(xEdgePx, ctrlXPx, w, h);
    }

    const pathD = `M ${xEdgePx.toFixed(2)} 0 Q ${ctrlXPx.toFixed(2)} ${(h * 0.5).toFixed(
      2
    )} ${xEdgePx.toFixed(2)} ${h.toFixed(2)}`;

    if (dividerShadowPathRef.current) {
      dividerShadowPathRef.current.setAttribute('d', pathD);
    }
    if (dividerPathRef.current) {
      dividerPathRef.current.setAttribute('d', pathD);
    }

    if (handleRef.current) {
      handleRef.current.style.left = '0px';
      handleRef.current.style.transform = `translate3d(${xApexPx.toFixed(2)}px, -50%, 0) translateX(-50%)`;
    }

    const { motionBlur: mb, aberration: ab } = propsRef.current;
    if (s.reducedMotion) {
      applyFilterValues('left', 0, 0, 0);
      applyFilterValues('right', 0, 0, 0);
    } else {
      applyFilterValues('left', s.leftTrail, mb, ab);
      applyFilterValues('right', s.rightTrail, mb, ab);
    }
  };

  const stopLoop = () => {
    const s = simRef.current;
    if (s.rafId !== null) {
      cancelAnimationFrame(s.rafId);
      s.rafId = null;
    }
    s.lastFrameTime = 0;
  };

  const startLoop = () => {
    const s = simRef.current;
    if (s.rafId !== null) return;
    s.lastFrameTime = performance.now();
    s.rafId = requestAnimationFrame(step);
  };

  const step = (now: number) => {
    const s = simRef.current;
    const rawDt = (now - s.lastFrameTime) / 1000;
    s.lastFrameTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.033);

    const {
      inertia: inrt,
      bend: bendMult,
      effectSide: sideMode,
      onPositionChange: onPos,
    } = propsRef.current;

    const clampedInertia = clamp(inrt, 0, 1);

    if (s.reducedMotion || clampedInertia <= 0.01) {
      s.currentX = s.targetX;
      s.vx = 0;
      s.bendPx = 0;
      s.vBend = 0;
      s.leftTrail = 0;
      s.rightTrail = 0;
      renderVisuals();
      const pct = Math.round(s.currentX * 100);
      if (pct !== s.lastAriaPercent) {
        s.lastAriaPercent = pct;
        setAriaValueNow(pct);
        onPos?.(pct);
      }
      s.rafId = null;
      return;
    }

    // Spring-damper for horizontal slider position (weighted resistance + inertia)
    const stiffness = lerp(520, 110, clampedInertia);
    const damping = lerp(42, 15.5, clampedInertia);

    const dispX = s.targetX - s.currentX;
    const accelX = dispX * stiffness - s.vx * damping;
    s.vx += accelX * dt;
    s.currentX += s.vx * dt;

    if (s.currentX < 0) {
      s.currentX = 0;
      if (s.vx < 0) s.vx *= -0.15;
    } else if (s.currentX > 1) {
      s.currentX = 1;
      if (s.vx > 0) s.vx *= -0.15;
    }

    // Speed-based bending curve (center bows opposite to motion with elastic settle)
    const w = Math.max(s.width, 1);
    const vxPx = s.vx * w;
    const xEdgePx = s.currentX * w;
    const maxBend = Math.min(34 * Math.max(bendMult, 0), w * 0.09);
    const edgeTaper = clamp(Math.min(xEdgePx, w - xEdgePx) / 36, 0, 1);
    const rawTargetBend = -vxPx * 0.015 * Math.max(bendMult, 0);
    const targetBend =
      maxBend > 0.1
        ? maxBend * Math.tanh(rawTargetBend / maxBend) * edgeTaper
        : 0;

    const bendStiffness = 260;
    const bendDamping = 17;
    const accelBend = (targetBend - s.bendPx) * bendStiffness - s.vBend * bendDamping;
    s.vBend += accelBend * dt;
    s.bendPx += s.vBend * dt;

    // Directional wake intensity for motion blur + chromatic aberration
    const speedNorm = clamp(Math.abs(vxPx) / 1350, 0, 1);
    const shapedIntensity = speedNorm > 0.015 ? Math.pow(speedNorm, 0.85) : 0;

    let targetLeft = 0;
    let targetRight = 0;
    if (sideMode === 'trailing') {
      if (vxPx > 12) targetLeft = shapedIntensity;
      else if (vxPx < -12) targetRight = shapedIntensity;
    } else if (sideMode === 'left') {
      targetLeft = shapedIntensity;
    } else if (sideMode === 'right') {
      targetRight = shapedIntensity;
    } else if (sideMode === 'both') {
      targetLeft = shapedIntensity;
      targetRight = shapedIntensity;
    }

    const leftRate = targetLeft > s.leftTrail ? 20 : 10.5;
    const rightRate = targetRight > s.rightTrail ? 20 : 10.5;
    s.leftTrail = lerp(s.leftTrail, targetLeft, 1 - Math.exp(-leftRate * dt));
    s.rightTrail = lerp(s.rightTrail, targetRight, 1 - Math.exp(-rightRate * dt));

    if (s.leftTrail < 0.004) s.leftTrail = 0;
    if (s.rightTrail < 0.004) s.rightTrail = 0;

    renderVisuals();

    const pct = Math.round(s.currentX * 100);
    if (pct !== s.lastAriaPercent) {
      s.lastAriaPercent = pct;
      setAriaValueNow(pct);
      onPos?.(pct);
    }

    const isSettled =
      !s.isDragging &&
      Math.abs(s.targetX - s.currentX) < 0.0004 &&
      Math.abs(s.vx) < 0.002 &&
      Math.abs(s.bendPx) < 0.08 &&
      Math.abs(s.vBend) < 0.5 &&
      s.leftTrail === 0 &&
      s.rightTrail === 0;

    if (isSettled) {
      s.currentX = s.targetX;
      s.vx = 0;
      s.bendPx = 0;
      s.vBend = 0;
      s.leftTrail = 0;
      s.rightTrail = 0;
      renderVisuals();
      s.rafId = null;
      return;
    }

    s.rafId = requestAnimationFrame(step);
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    simRef.current.reducedMotion = mq.matches;
    const onMotionChange = (e: MediaQueryListEvent) => {
      simRef.current.reducedMotion = e.matches;
      renderVisuals();
    };
    mq.addEventListener('change', onMotionChange);

    const updateBounds = () => {
      const rect = el.getBoundingClientRect();
      simRef.current.width = rect.width;
      simRef.current.height = rect.height;
      if (svgRef.current && rect.width > 0 && rect.height > 0) {
        svgRef.current.setAttribute(
          'viewBox',
          `0 0 ${rect.width.toFixed(1)} ${rect.height.toFixed(1)}`
        );
      }
      renderVisuals();
    };

    updateBounds();

    const observer = new ResizeObserver(updateBounds);
    observer.observe(el);

    return () => {
      mq.removeEventListener('change', onMotionChange);
      observer.disconnect();
      stopLoop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Measure cached beforeSrc image if already loaded before hydration
  useEffect(() => {
    const img = beforeImgRef.current;
    if (!aspect && img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      setNaturalAspect(`${img.naturalWidth}/${img.naturalHeight}`);
    }
  }, [aspect, beforeSrc]);

  useEffect(() => {
    const s = simRef.current;
    if (!s.isDragging) {
      s.targetX = clamp(defaultPosition, 0, 100) / 100;
      startLoop();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultPosition]);

  const getRatioFromClientX = (clientX: number): number => {
    const el = containerRef.current;
    if (!el) return simRef.current.targetX;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return simRef.current.targetX;
    return clamp((clientX - rect.left) / rect.width, 0, 1);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const s = simRef.current;
    if (s.activePointerId !== null) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    s.activePointerId = e.pointerId;
    s.isDragging = true;
    setIsDraggingUI(true);

    const ratio = getRatioFromClientX(e.clientX);
    s.targetX = ratio;
    s.lastPointerRatio = ratio;
    s.lastPointerTime = performance.now();
    s.pointerVx = 0;

    startLoop();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = simRef.current;
    if (!s.isDragging || s.activePointerId !== e.pointerId) return;

    const now = performance.now();
    const ratio = getRatioFromClientX(e.clientX);
    const dt = (now - s.lastPointerTime) / 1000;

    if (dt > 0.002) {
      const instantVx = (ratio - s.lastPointerRatio) / dt;
      s.pointerVx = lerp(s.pointerVx, instantVx, 0.5);
      s.lastPointerRatio = ratio;
      s.lastPointerTime = now;
    }

    s.targetX = ratio;
    startLoop();
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = simRef.current;
    if (!s.isDragging || s.activePointerId !== e.pointerId) return;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    s.activePointerId = null;
    s.isDragging = false;
    setIsDraggingUI(false);

    const releaseAge = (performance.now() - s.lastPointerTime) / 1000;
    if (!s.reducedMotion && releaseAge < 0.08 && Math.abs(s.pointerVx) > 0.2) {
      const coastGain = 0.035 + clamp(propsRef.current.inertia, 0, 1) * 0.065;
      s.targetX = clamp(s.targetX + s.pointerVx * coastGain, 0, 1);
    }

    startLoop();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const s = simRef.current;
    const stepSize = e.shiftKey ? 0.1 : 0.025;
    let next: number | null = null;

    if (e.key === 'ArrowLeft') next = clamp(s.targetX - stepSize, 0, 1);
    else if (e.key === 'ArrowRight') next = clamp(s.targetX + stepSize, 0, 1);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = 1;

    if (next !== null) {
      e.preventDefault();
      s.targetX = next;
      startLoop();
    }
  };

  const initialPct = `${(initialRatio * 100).toFixed(2)}%`;
  const resolvedAspectRatio = aspect || naturalAspect || '16/10';
  const { className: maxWidthClass, maxWidth: inlineMaxWidth } = resolveSliderMaxWidth(maxWidth);

  return (
    <div
      ref={containerRef}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={ariaValueNow}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onKeyDown={handleKeyDown}
      style={{
        aspectRatio: resolvedAspectRatio,
        touchAction: 'pan-y',
        ...(inlineMaxWidth ? { maxWidth: inlineMaxWidth } : {}),
      }}
      className={`group/slider relative w-full select-none overflow-hidden border border-[var(--border-default)] bg-[var(--bg-card-inner)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 ${
        isDraggingUI ? 'cursor-grabbing' : 'cursor-ew-resize'
      } ${maxWidthClass} ${className}`}
    >
      {/* Hidden SVG filter definitions for RGB chromatic aberration + horizontal motion blur */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute h-0 w-0 overflow-hidden"
      >
        <defs>
          <MotionAberrationFilter
            id={leftFilterId}
            blurRef={leftBlurNodeRef}
            redOffsetRef={leftRedOffsetRef}
            blueOffsetRef={leftBlueOffsetRef}
          />
          <MotionAberrationFilter
            id={rightFilterId}
            blurRef={rightBlurNodeRef}
            redOffsetRef={rightRedOffsetRef}
            blueOffsetRef={rightBlueOffsetRef}
          />
        </defs>
      </svg>

      {/* Left (Base) Layer */}
      <div className="isolate z-0 absolute inset-0 overflow-hidden">
        <div ref={leftFilterWrapperRef} className="h-full w-full">
          {before ??
            (beforeSrc ? (
              <img
                ref={beforeImgRef}
                width={beforeImage?.width}
                height={beforeImage?.height}
                sizes={beforeImage?.sizes}
                srcSet={beforeImage?.srcset}
                loading="lazy"
                decoding="async"
                src={beforeSrc}
                alt={beforeAlt}
                draggable={false}
                data-lightbox-ignore
                onLoad={(e) => {
                  if (!aspect && e.currentTarget.naturalWidth > 0 && e.currentTarget.naturalHeight > 0) {
                    setNaturalAspect(`${e.currentTarget.naturalWidth}/${e.currentTarget.naturalHeight}`);
                  }
                }}
                className="h-full w-full object-cover pointer-events-none block"
              />
            ) : null)}
        </div>
        {showLabels && beforeLabel && (
          <span className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-full bg-[var(--overlay-label)] px-2.5 py-1 text-xs font-medium text-[var(--text-inverse)] backdrop-blur-md">
            {beforeLabel}
          </span>
        )}
      </div>

      {/* Right (Clipped) Layer */}
      <div
        ref={rightClipRef}
        className="isolate z-10 absolute inset-0 overflow-hidden"
        style={{
          clipPath: `polygon(${initialPct} 0%, ${initialPct} 100%, 100% 100%, 100% 0%)`,
        }}
      >
        <div ref={rightFilterWrapperRef} className="h-full w-full">
          {after ??
            (afterSrc ? (
              <img
                width={afterImage?.width}
                height={afterImage?.height}
                sizes={afterImage?.sizes}
                srcSet={afterImage?.srcset}
                loading="lazy"
                decoding="async"
                src={afterSrc}
                alt={afterAlt}
                draggable={false}
                data-lightbox-ignore
                className="h-full w-full object-cover pointer-events-none block"
              />
            ) : null)}
        </div>
        {showLabels && afterLabel && (
          <span className="pointer-events-none absolute bottom-3 right-3 z-10 rounded-full bg-[var(--overlay-label)] px-2.5 py-1 text-xs font-medium text-[var(--text-inverse)] backdrop-blur-md border border-[var(--overlay-hover)]">
            {afterLabel}
          </span>
        )}
      </div>

      {/* Curved SVG Divider Line */}
      <svg
        ref={svgRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 h-full w-full overflow-visible"
        preserveAspectRatio="none"
      >
        <path
          ref={dividerShadowPathRef}
          d=""
          fill="none"
          stroke="var(--slider-outline)"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          ref={dividerPathRef}
          d=""
          fill="none"
          stroke="var(--slider-line)"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>

      {/* Circular Handle Knob on the Curve Apex */}
      <div
        ref={handleRef}
        aria-hidden="true"
        style={{
          left: initialPct,
          top: '50%',
          transform: 'translate3d(-50%, -50%, 0)',
        }}
        className="pointer-events-none absolute z-30 will-change-transform"
      >
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-emphasis)] shadow-[var(--shadow-slider)] transition-transform duration-150 ease-[var(--ease-out)] ${
            isDraggingUI
              ? 'scale-95'
              : '[@media(hover:hover)_and_(pointer:fine)]:group-hover/slider:scale-105'
          }`}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            className="text-[var(--text-emphasis)]"
          >
            <path
              d="M5.75 4.75L2.75 8L5.75 11.25"
              stroke="currentColor"
              strokeWidth="1.65"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M10.25 4.75L13.25 8L10.25 11.25"
              stroke="currentColor"
              strokeWidth="1.65"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>
    </div>
  );
};

export default ComparisonSlider;
