import React, { useCallback, useEffect, useId, useRef, useState } from 'react';

interface RacingSmokeTextProps {
  children: React.ReactNode;
}

interface TrailPoint {
  x: number;
  y: number;
}

type TrailVariant = 'nitroCore' | 'cobaltJet' | 'cyanPlasma' | 'deepCobalt';
type TrailLayer = 'deepBlur' | 'midCore' | 'hairline';

interface RacingTrail {
  points: TrailPoint[];
  tailVx: number;
  tailVy: number;
  headVx: number;
  headVy: number;
  maxWidth: number;
  age: number;
  life: number;
  alpha: number;
  variant: TrailVariant;
  layer: TrailLayer;
  waveFreq: number;
  waveAmp: number;
  wavePhase: number;
  curlAccel: number;
}

interface SmokeWisp {
  x: number;
  y: number;
  vx: number;
  vy: number;
  scaleX: number;
  scaleY: number;
  targetScaleX: number;
  targetScaleY: number;
  rotation: number;
  angularVel: number;
  age: number;
  life: number;
  alpha: number;
  stampIdx: number;
  turbPhase: number;
  turbFreq: number;
  wakeSign: number;
}

const CANVAS_PAD_LEFT = 320;
const CANVAS_PAD_TOP = 54;
const CANVAS_PAD_RIGHT = 54;
const CANVAS_PAD_BOTTOM = 42;

const LAUNCH_DURATION_MS = 360;
const LAUNCH_ANTICIPATION_X = -8;
const LAUNCH_PEAK_X = 32;
const HOVER_SETTLE_X = 16;

const MAX_ACTIVE_TRAILS = 76;
const MAX_ACTIVE_WISPS = 24;

const SMOKE_STAMP_SRC_W = 240;
const SMOKE_STAMP_SRC_H = 108;
const SMOKE_STAMP_DRAW_W = 160;
const SMOKE_STAMP_DRAW_H = 72;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * Evaluates cubic-bezier(0.23, 1, 0.32, 1) (matching `--ease-out`)
 * to synchronize visual optics with the Web Animations API launch curve.
 */
const solveEaseOut = (u: number): number => {
  if (u <= 0) return 0;
  if (u >= 1) return 1;

  const x1 = 0.23;
  const y1 = 1.0;
  const x2 = 0.32;
  const y2 = 1.0;

  let t = u;
  for (let i = 0; i < 5; i += 1) {
    const inv = 1 - t;
    const bx = 3 * inv * inv * t * x1 + 3 * inv * t * t * x2 + t * t * t - u;
    const dbx =
      3 * inv * inv * x1 + 6 * inv * t * (x2 - x1) + 3 * t * t * (1 - x2);
    if (Math.abs(dbx) < 1e-5) break;
    t = clamp(t - bx / dbx, 0, 1);
  }

  const inv = 1 - t;
  return 3 * inv * inv * t * y1 + 3 * inv * t * t * y2 + t * t * t;
};

/**
 * Returns the instantaneous horizontal offset, pitch, and velocity stretch
 * of the foreground text during the 360ms nitro launch, matching `textEl.animate(...)`.
 */
const sampleLaunchPose = (
  elapsedMs: number,
  sustainHover: boolean
): { x: number; skewDeg: number; scaleX: number } => {
  const u = clamp(elapsedMs / LAUNCH_DURATION_MS, 0, 1);
  const p = solveEaseOut(u);
  const endX = sustainHover ? HOVER_SETTLE_X : 0;

  if (p < 0.14) {
    const k = p / 0.14;
    return {
      x: LAUNCH_ANTICIPATION_X * k,
      skewDeg: 2.4 * k,
      scaleX: 1 - 0.015 * k,
    };
  }
  if (p < 0.42) {
    const k = (p - 0.14) / 0.28;
    return {
      x: LAUNCH_ANTICIPATION_X + (LAUNCH_PEAK_X - LAUNCH_ANTICIPATION_X) * k,
      skewDeg: 2.4 + (-6.5 - 2.4) * k,
      scaleX: 0.985 + 0.05 * k,
    };
  }
  const k = (p - 0.42) / 0.58;
  return {
    x: LAUNCH_PEAK_X + (endX - LAUNCH_PEAK_X) * k,
    skewDeg: -6.5 * (1 - k),
    scaleX: 1.035 - 0.035 * k,
  };
};

/** Deterministic 2D hash for procedural FBM smoke textures. */
const hash2D = (ix: number, iy: number, seed: number): number => {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
};

const valueNoise2D = (x: number, y: number, seed: number): number => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;

  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
};

const fbm2D = (x: number, y: number, seed: number): number => {
  let value = 0;
  let amp = 0.54;
  let freq = 1;
  for (let i = 0; i < 3; i += 1) {
    value += amp * valueNoise2D(x * freq, y * freq, seed + i * 19.3);
    freq *= 2.05;
    amp *= 0.48;
  }
  return value;
};

let cachedSmokeStamps: HTMLCanvasElement[] | null = null;

/**
 * Generates irregular, domain-warped FBM vapor stamps stretched horizontally
 * in cool cryogenic slate-blue tones for the nitro exhaust mist.
 */
const getSmokeStamps = (): HTMLCanvasElement[] => {
  if (cachedSmokeStamps) return cachedSmokeStamps;

  const configs: Array<{ seed: number; rgb: [number, number, number] }> = [
    { seed: 1.7, rgb: [32, 52, 108] }, // Deep nitro cobalt mist
    { seed: 7.3, rgb: [38, 86, 178] }, // Electric cryogenic vapor
    { seed: 13.9, rgb: [42, 58, 96] }, // Cool steel-blue exhaust haze
    { seed: 21.4, rgb: [54, 108, 204] }, // Luminous azure pressure mist
  ];

  cachedSmokeStamps = configs.map(({ seed, rgb }) => {
    const offscreen = document.createElement('canvas');
    offscreen.width = SMOKE_STAMP_SRC_W;
    offscreen.height = SMOKE_STAMP_SRC_H;
    const octx = offscreen.getContext('2d');
    if (!octx) return offscreen;

    const img = octx.createImageData(SMOKE_STAMP_SRC_W, SMOKE_STAMP_SRC_H);
    const data = img.data;
    const [r, g, b] = rgb;

    for (let py = 0; py < SMOKE_STAMP_SRC_H; py += 1) {
      const v = (py / (SMOKE_STAMP_SRC_H - 1)) * 2 - 1;
      for (let px = 0; px < SMOKE_STAMP_SRC_W; px += 1) {
        const u = (px / (SMOKE_STAMP_SRC_W - 1)) * 2 - 1;

        const warpX = (fbm2D(u * 2.0 + seed, v * 3.2 + seed, seed) - 0.5) * 0.72;
        const warpY =
          (fbm2D(u * 1.7 + seed + 11.3, v * 3.7 + seed + 5.1, seed + 4.2) - 0.5) *
          0.62;

        const baseNoise = fbm2D(
          (u + warpX) * 1.9 + seed * 1.9,
          (v + warpY) * 6.2 + seed * 1.3,
          seed + 9.7
        );
        const ridgeSample = fbm2D(
          (u + warpX * 1.3) * 3.1 + seed * 0.7,
          (v + warpY * 1.15) * 8.4 + seed * 2.1,
          seed + 17.5
        );
        const filament = Math.pow(1 - Math.abs(ridgeSample * 2 - 1), 1.35);
        const density = baseNoise * 0.48 + filament * 0.52;

        const vCenter = 0.16 * Math.sin(u * 2.5 + seed);
        const spanX = u < 0 ? 0.96 : 0.86;
        const distX = clamp(Math.abs(u) / (spanX + warpX * 0.16), 0, 1);
        const distY = clamp(
          Math.abs(v - vCenter) / (0.78 + warpY * 0.28),
          0,
          1
        );

        const envX = Math.pow(Math.cos(distX * Math.PI * 0.5), 1.5);
        const envY = Math.pow(Math.cos(distY * Math.PI * 0.5), 1.75);

        const sculpted = smoothstep(0.32, 0.72, density);
        const alpha = clamp(envX * envY * sculpted, 0, 1);

        const idx = (py * SMOKE_STAMP_SRC_W + px) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = Math.round(alpha * 255);
      }
    }

    octx.putImageData(img, 0, 0);
    return offscreen;
  });

  return cachedSmokeStamps;
};

const createGradientForTrail = (
  ctx: CanvasRenderingContext2D,
  tail: TrailPoint,
  head: TrailPoint,
  variant: TrailVariant,
  alpha: number
): CanvasGradient => {
  const grad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);

  if (variant === 'nitroCore') {
    grad.addColorStop(0, 'rgba(23, 65, 204, 0)');
    grad.addColorStop(0.22, `rgba(36, 91, 255, ${(alpha * 0.48).toFixed(4)})`);
    grad.addColorStop(0.60, `rgba(46, 138, 255, ${(alpha * 0.92).toFixed(4)})`);
    grad.addColorStop(0.89, `rgba(92, 198, 255, ${alpha.toFixed(4)})`);
    grad.addColorStop(1, `rgba(186, 232, 255, ${(alpha * 0.85).toFixed(4)})`);
  } else if (variant === 'cobaltJet') {
    grad.addColorStop(0, 'rgba(18, 52, 178, 0)');
    grad.addColorStop(0.24, `rgba(36, 91, 255, ${(alpha * 0.52).toFixed(4)})`);
    grad.addColorStop(0.64, `rgba(56, 122, 255, ${(alpha * 0.94).toFixed(4)})`);
    grad.addColorStop(0.90, `rgba(112, 176, 255, ${alpha.toFixed(4)})`);
    grad.addColorStop(1, `rgba(164, 214, 255, ${(alpha * 0.78).toFixed(4)})`);
  } else if (variant === 'cyanPlasma') {
    grad.addColorStop(0, 'rgba(14, 108, 214, 0)');
    grad.addColorStop(0.26, `rgba(24, 148, 255, ${(alpha * 0.48).toFixed(4)})`);
    grad.addColorStop(0.66, `rgba(56, 189, 255, ${(alpha * 0.90).toFixed(4)})`);
    grad.addColorStop(0.91, `rgba(128, 224, 255, ${alpha.toFixed(4)})`);
    grad.addColorStop(1, `rgba(210, 244, 255, ${(alpha * 0.80).toFixed(4)})`);
  } else {
    grad.addColorStop(0, 'rgba(12, 34, 128, 0)');
    grad.addColorStop(0.28, `rgba(23, 65, 204, ${(alpha * 0.50).toFixed(4)})`);
    grad.addColorStop(0.66, `rgba(36, 91, 255, ${(alpha * 0.90).toFixed(4)})`);
    grad.addColorStop(0.90, `rgba(82, 128, 255, ${(alpha * 0.98).toFixed(4)})`);
    grad.addColorStop(1, `rgba(126, 174, 255, ${(alpha * 0.70).toFixed(4)})`);
  }

  return grad;
};

/**
 * Draws an aerodynamic tapered ribbon polygon from a trail's point history:
 * feather-thin at the dissipating tail, building to a defined leading shoulder,
 * and tapering cleanly to a crisp supersonic leading tip.
 */
const drawTaperedRibbon = (
  ctx: CanvasRenderingContext2D,
  trail: RacingTrail,
  alpha: number,
  widthMultiplier: number
) => {
  const pts = trail.points;
  const count = pts.length;
  if (count < 2) return;

  const tail = pts[0];
  const head = pts[count - 1];
  if (Math.hypot(head.x - tail.x, head.y - tail.y) < 1) return;

  const leftEdge: TrailPoint[] = [];
  const rightEdge: TrailPoint[] = [];

  for (let i = 0; i < count; i += 1) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(count - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const segLen = Math.hypot(dx, dy);
    if (segLen < 0.001) continue;

    const nx = -dy / segLen;
    const ny = dx / segLen;

    const u = i / (count - 1);
    const profile =
      u < 0.78
        ? Math.pow(u / 0.78, 1.05)
        : 1 - 0.84 * Math.pow((u - 0.78) / 0.22, 1.6);

    const progress = trail.age / trail.life;
    const hw =
      trail.maxWidth *
      0.5 *
      widthMultiplier *
      profile *
      (1 - 0.16 * progress);

    leftEdge.push({ x: pts[i].x + nx * hw, y: pts[i].y + ny * hw });
    rightEdge.push({ x: pts[i].x - nx * hw, y: pts[i].y - ny * hw });
  }

  if (leftEdge.length < 2) return;

  ctx.fillStyle = createGradientForTrail(ctx, tail, head, trail.variant, alpha);
  ctx.beginPath();
  ctx.moveTo(leftEdge[0].x, leftEdge[0].y);
  for (let i = 1; i < leftEdge.length; i += 1) {
    ctx.lineTo(leftEdge[i].x, leftEdge[i].y);
  }
  for (let i = rightEdge.length - 1; i >= 0; i -= 1) {
    ctx.lineTo(rightEdge[i].x, rightEdge[i].y);
  }
  ctx.closePath();
  ctx.fill();
};

/**
 * Draws focused horizontal aerodynamic blue nitro jet plumes behind the
 * accelerating text to anchor the high-pressure thrust wake.
 */
const drawNitroJetPlume = (
  ctx: CanvasRenderingContext2D,
  textWidth: number,
  textHeight: number,
  displayX: number,
  intensity: number
) => {
  if (intensity <= 0.02) return;

  const anchorX = CANVAS_PAD_LEFT + displayX + textWidth * 0.22;
  const centerY = CANVAS_PAD_TOP + textHeight * 0.52;
  const jetLen = 120 + intensity * 145;

  // Outer wide cobalt slipstream cone
  const outerH = textHeight * (0.38 + intensity * 0.18);
  const outerGrad = ctx.createLinearGradient(anchorX - jetLen, centerY, anchorX, centerY);
  outerGrad.addColorStop(0, 'rgba(36, 91, 255, 0)');
  outerGrad.addColorStop(0.55, `rgba(36, 91, 255, ${(intensity * 0.16).toFixed(4)})`);
  outerGrad.addColorStop(0.88, `rgba(56, 152, 255, ${(intensity * 0.28).toFixed(4)})`);
  outerGrad.addColorStop(1, 'rgba(120, 210, 255, 0)');

  ctx.fillStyle = outerGrad;
  ctx.beginPath();
  ctx.moveTo(anchorX - jetLen, centerY);
  ctx.quadraticCurveTo(
    anchorX - jetLen * 0.35,
    centerY - outerH * 0.72,
    anchorX + 10,
    centerY - outerH * 0.36
  );
  ctx.lineTo(anchorX + 14, centerY + outerH * 0.36);
  ctx.quadraticCurveTo(
    anchorX - jetLen * 0.35,
    centerY + outerH * 0.72,
    anchorX - jetLen,
    centerY
  );
  ctx.closePath();
  ctx.fill();

  // Tight intense cyan-blue core thrust spear
  const coreLen = jetLen * 0.78;
  const coreH = textHeight * (0.15 + intensity * 0.10);
  const coreGrad = ctx.createLinearGradient(anchorX - coreLen, centerY, anchorX, centerY);
  coreGrad.addColorStop(0, 'rgba(0, 163, 255, 0)');
  coreGrad.addColorStop(0.5, `rgba(42, 168, 255, ${(intensity * 0.24).toFixed(4)})`);
  coreGrad.addColorStop(0.86, `rgba(148, 224, 255, ${(intensity * 0.38).toFixed(4)})`);
  coreGrad.addColorStop(1, 'rgba(214, 245, 255, 0)');

  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.moveTo(anchorX - coreLen, centerY);
  ctx.quadraticCurveTo(
    anchorX - coreLen * 0.32,
    centerY - coreH * 0.8,
    anchorX + 4,
    centerY - coreH * 0.25
  );
  ctx.lineTo(anchorX + 6, centerY + coreH * 0.25);
  ctx.quadraticCurveTo(
    anchorX - coreLen * 0.32,
    centerY + coreH * 0.8,
    anchorX - coreLen,
    centerY
  );
  ctx.closePath();
  ctx.fill();
};

/**
 * Renders an upright phrase that surges forward on hover/launch with
 * intense horizontal directional motion blur, layered electric-blue nitro
 * dispersion, supersonic tapered blue nitro trails, and cool cryogenic mist.
 */
export const RacingSmokeText: React.FC<RacingSmokeTextProps> = ({ children }) => {
  const rawId = useId();
  const cleanId = rawId.replace(/:/g, '');
  const filterId = `racing-blur-${cleanId}`;
  const smearFilterId = `racing-smear-${cleanId}`;
  const smearFarFilterId = `racing-smear-far-${cleanId}`;
  const opticFilterId = `racing-optic-${cleanId}`;
  const echoFilterId = `racing-echo-${cleanId}`;

  const wrapperRef = useRef<HTMLSpanElement | null>(null);
  const textRef = useRef<HTMLSpanElement | null>(null);
  const smearGhostRef = useRef<HTMLSpanElement | null>(null);
  const smearFarGhostRef = useRef<HTMLSpanElement | null>(null);
  const nitroDeepGhostRef = useRef<HTMLSpanElement | null>(null);
  const nitroCyanGhostRef = useRef<HTMLSpanElement | null>(null);
  const nitroEchoGhostRef = useRef<HTMLSpanElement | null>(null);
  const blurNodeRef = useRef<SVGFEGaussianBlurElement | null>(null);
  const smearBlurNodeRef = useRef<SVGFEGaussianBlurElement | null>(null);
  const smearFarBlurNodeRef = useRef<SVGFEGaussianBlurElement | null>(null);
  const opticBlurNodeRef = useRef<SVGFEGaussianBlurElement | null>(null);
  const echoBlurNodeRef = useRef<SVGFEGaussianBlurElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const trailsRef = useRef<RacingTrail[]>([]);
  const smokeRef = useRef<SmokeWisp[]>([]);
  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef(0);
  const isHoveredRef = useRef(false);
  const lastTrailEmitRef = useRef(0);
  const lastSmokeEmitRef = useRef(0);
  const reducedMotionRef = useRef(false);

  const blurStateRef = useRef({
    current: 0,
    target: 0,
    aberration: 0,
    targetAberration: 0,
    smear: 0,
    targetSmear: 0,
    echo: 0,
    targetEcho: 0,
    jet: 0,
    targetJet: 0,
    displayX: 0,
    displaySkew: 0,
    displayScaleX: 1,
  });

  const launchStateRef = useRef<{
    active: boolean;
    startTime: number;
    sustainHover: boolean;
    followThroughEmitted: number;
  }>({
    active: false,
    startTime: 0,
    sustainHover: false,
    followThroughEmitted: 0,
  });

  const [isRacing, setIsRacing] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const syncCanvasSize = useCallback(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return null;

    const w = wrapper.offsetWidth + CANVAS_PAD_LEFT + CANVAS_PAD_RIGHT;
    const h = wrapper.offsetHeight + CANVAS_PAD_TOP + CANVAS_PAD_BOTTOM;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (
      canvas.width !== Math.round(w * dpr) ||
      canvas.height !== Math.round(h * dpr)
    ) {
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

  const spawnTrail = useCallback(
    (textWidth: number, textHeight: number, burst = false) => {
      if (trailsRef.current.length >= MAX_ACTIVE_TRAILS) {
        trailsRef.current.shift();
      }

      // Focus trails into a supersonic horizontal nitro core with aerodynamic edge jets
      const streamPick = Math.random();
      const yNorm =
        streamPick < 0.34
          ? 0.08 + Math.random() * 0.24
          : streamPick < 0.68
            ? 0.66 + Math.random() * 0.26
            : 0.28 + Math.random() * 0.42;

      const isEdgeStream = yNorm < 0.24 || yNorm > 0.76;
      const spreadX = isEdgeStream
        ? textWidth * (burst ? 0.62 : 0.42)
        : textWidth * (burst ? 0.40 : 0.24);
      const x = CANVAS_PAD_LEFT + 4 + Math.random() * Math.max(20, spreadX);
      const y = CANVAS_PAD_TOP + textHeight * yNorm;

      const layerRoll = Math.random();
      const layer: TrailLayer =
        layerRoll < 0.26 ? 'deepBlur' : layerRoll < 0.72 ? 'midCore' : 'hairline';

      const variantRoll = Math.random();
      const variant: TrailVariant =
        variantRoll < 0.32
          ? 'nitroCore'
          : variantRoll < 0.66
            ? 'cobaltJet'
            : variantRoll < 0.88
              ? 'cyanPlasma'
              : 'deepCobalt';

      const baseTailSpeed = burst
        ? 13.0 + Math.random() * 13.0
        : 8.0 + Math.random() * 7.5;
      const tailSpeed =
        layer === 'hairline'
          ? baseTailSpeed * 1.2
          : layer === 'deepBlur'
            ? baseTailSpeed * 0.88
            : baseTailSpeed;

      const headSpeed = burst
        ? 1.3 + Math.random() * 2.1
        : 1.0 + Math.random() * 1.4;

      const maxWidth =
        layer === 'deepBlur'
          ? 4.8 + Math.random() * 3.4
          : layer === 'hairline'
            ? 0.9 + Math.random() * 0.75
            : 2.1 + Math.random() * 1.7;

      const life =
        layer === 'deepBlur'
          ? (burst ? 28 : 24) + Math.random() * 13
          : layer === 'hairline'
            ? (burst ? 34 : 28) + Math.random() * 15
            : (burst ? 34 : 28) + Math.random() * 15;

      const alphaBase =
        layer === 'deepBlur'
          ? burst
            ? 0.26 + Math.random() * 0.14
            : 0.19 + Math.random() * 0.11
          : layer === 'hairline'
            ? burst
              ? 0.70 + Math.random() * 0.26
              : 0.54 + Math.random() * 0.26
            : burst
              ? 0.88 + Math.random() * 0.12
              : 0.70 + Math.random() * 0.22;

      const wakeSign = yNorm < 0.5 ? -1 : 1;
      const curved = Math.random() < 0.58;
      const tailVy = curved
        ? (Math.random() - 0.5) * 0.85 + wakeSign * (0.2 + Math.random() * 0.55)
        : (Math.random() - 0.5) * 0.24;
      const headVy = tailVy * 0.14;

      // Seed ordered strictly left-tail [0] -> right-leading-edge [last]
      const seedSpan = burst ? 22 + Math.random() * 22 : 12 + Math.random() * 14;
      const points: TrailPoint[] = [
        { x: x - seedSpan, y: y - tailVy * 1.9 },
        { x: x - seedSpan * 0.5, y: y - tailVy * 0.9 },
        { x, y },
      ];

      trailsRef.current.push({
        points,
        tailVx: -tailSpeed,
        tailVy,
        headVx: -headSpeed,
        headVy,
        maxWidth,
        age: 0,
        life,
        alpha: alphaBase,
        variant,
        layer,
        waveFreq: 0.17 + Math.random() * 0.2,
        waveAmp: curved ? 0.36 + Math.random() * 0.65 : 0.14 + Math.random() * 0.24,
        wavePhase: Math.random() * Math.PI * 2,
        curlAccel: wakeSign * (curved ? 0.028 + Math.random() * 0.06 : 0.008 + Math.random() * 0.02),
      });
    },
    []
  );

  const spawnSmoke = useCallback(
    (textWidth: number, textHeight: number, burst = false) => {
      if (smokeRef.current.length >= MAX_ACTIVE_WISPS) {
        smokeRef.current.shift();
      }

      const yNorm = 0.20 + Math.random() * 0.60;
      const wakeSign = yNorm < 0.5 ? -1 : 1;
      const spreadX = burst ? textWidth * 0.36 : textWidth * 0.2;
      const x = CANVAS_PAD_LEFT - 4 + Math.random() * Math.max(14, spreadX);
      const y = CANVAS_PAD_TOP + textHeight * yNorm;

      const scaleX = burst ? 0.68 + Math.random() * 0.48 : 0.56 + Math.random() * 0.34;
      const scaleY = burst ? 0.23 + Math.random() * 0.15 : 0.20 + Math.random() * 0.12;

      smokeRef.current.push({
        x,
        y,
        vx: -(burst ? 4.6 + Math.random() * 3.6 : 2.8 + Math.random() * 2.2),
        vy: wakeSign * (0.1 + Math.random() * 0.22) + (Math.random() - 0.5) * 0.2,
        scaleX,
        scaleY,
        targetScaleX: scaleX * (1.75 + Math.random() * 0.6),
        targetScaleY: scaleY * (2.15 + Math.random() * 0.8),
        rotation: (Math.random() - 0.5) * 0.14 + wakeSign * 0.04,
        angularVel: wakeSign * (0.008 + Math.random() * 0.014),
        age: 0,
        life: (burst ? 46 : 38) + Math.random() * 18,
        alpha: burst ? 0.092 + Math.random() * 0.05 : 0.045 + Math.random() * 0.028,
        stampIdx: Math.floor(Math.random() * 4),
        turbPhase: Math.random() * Math.PI * 2,
        turbFreq: 0.1 + Math.random() * 0.1,
        wakeSign,
      });
    },
    []
  );

  const startLoop = useCallback(() => {
    if (rafRef.current !== null || reducedMotionRef.current) return;

    const tick = (now: number) => {
      const canvas = canvasRef.current;
      const metrics = syncCanvasSize();
      if (!canvas || !metrics) {
        rafRef.current = null;
        lastFrameTimeRef.current = 0;
        return;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafRef.current = null;
        lastFrameTimeRef.current = 0;
        return;
      }

      const prevTime = lastFrameTimeRef.current || now - 16.6667;
      lastFrameTimeRef.current = now;
      const dt = clamp((now - prevTime) / 16.6667, 0.25, 2.5);

      const launch = launchStateRef.current;
      let surgeEnergy = 0;
      let targetDisplayX = isHoveredRef.current ? HOVER_SETTLE_X : 0;
      let targetDisplaySkew = 0;
      let targetDisplayScaleX = 1;

      if (launch.active) {
        const elapsed = now - launch.startTime;
        if (elapsed >= LAUNCH_DURATION_MS) {
          launch.active = false;
        } else {
          const pose = sampleLaunchPose(elapsed, launch.sustainHover);
          targetDisplayX = pose.x;
          targetDisplaySkew = pose.skewDeg;
          targetDisplayScaleX = pose.scaleX;

          // Peak optical/nitro blur spans across the forward surge & settle deceleration
          const rise = smoothstep(0, 20, elapsed);
          const fall = 1 - smoothstep(105, 345, elapsed);
          surgeEnergy = rise * fall;

          // Staggered nitro follow-through burst during peak acceleration
          if (elapsed > 18 && elapsed < 155 && launch.followThroughEmitted < 2) {
            launch.followThroughEmitted += 1;
            for (let i = 0; i < 9; i += 1) {
              spawnTrail(metrics.textWidth, metrics.textHeight, true);
            }
            spawnSmoke(metrics.textWidth, metrics.textHeight, true);
          }
        }
      }

      const optics = blurStateRef.current;
      const hoverSustainBlur = isHoveredRef.current ? 0.72 : 0;
      const hoverSustainAberration = isHoveredRef.current ? 1.65 : 0;
      const hoverSustainSmear = isHoveredRef.current ? 0.18 : 0;
      const hoverSustainEcho = isHoveredRef.current ? 0.12 : 0;
      const hoverSustainJet = isHoveredRef.current ? 0.34 : 0;

      optics.target = Math.max(hoverSustainBlur, surgeEnergy * 9.5);
      optics.targetAberration = Math.max(hoverSustainAberration, surgeEnergy * 8.4);
      optics.targetSmear = Math.max(hoverSustainSmear, surgeEnergy * 0.56);
      optics.targetEcho = Math.max(hoverSustainEcho, surgeEnergy * 0.36);
      optics.targetJet = Math.max(hoverSustainJet, surgeEnergy * 1.05);

      const opticSmooth = 1 - Math.pow(0.70, dt);
      const dispSmooth = 1 - Math.pow(0.58, dt);
      optics.current += (optics.target - optics.current) * opticSmooth;
      optics.aberration += (optics.targetAberration - optics.aberration) * opticSmooth;
      optics.smear += (optics.targetSmear - optics.smear) * opticSmooth;
      optics.echo += (optics.targetEcho - optics.echo) * opticSmooth;
      optics.jet += (optics.targetJet - optics.jet) * opticSmooth;
      optics.displayX += (targetDisplayX - optics.displayX) * dispSmooth;
      optics.displaySkew += (targetDisplaySkew - optics.displaySkew) * dispSmooth;
      optics.displayScaleX += (targetDisplayScaleX - optics.displayScaleX) * dispSmooth;

      if (Math.abs(optics.current) < 0.015 && optics.target === 0) optics.current = 0;
      if (Math.abs(optics.aberration) < 0.015 && optics.targetAberration === 0) {
        optics.aberration = 0;
      }
      if (Math.abs(optics.smear) < 0.008 && optics.targetSmear === 0) optics.smear = 0;
      if (Math.abs(optics.echo) < 0.008 && optics.targetEcho === 0) optics.echo = 0;
      if (Math.abs(optics.jet) < 0.01 && optics.targetJet === 0) optics.jet = 0;

      if (blurNodeRef.current) {
        blurNodeRef.current.setAttribute(
          'stdDeviation',
          `${optics.current.toFixed(2)} 0`
        );
      }

      const textEl = textRef.current;
      if (textEl) {
        textEl.style.filter = optics.current > 0.03 ? `url(#${filterId})` : 'none';
      }

      const skewFragment =
        Math.abs(optics.displaySkew) > 0.05
          ? ` skewX(${optics.displaySkew.toFixed(2)}deg)`
          : '';
      const scaleFragment =
        Math.abs(optics.displayScaleX - 1) > 0.002
          ? ` scaleX(${optics.displayScaleX.toFixed(4)})`
          : '';
      const poseSuffix = `${skewFragment}${scaleFragment}`;

      // 1. Dual-tap trailing ink directional motion-blur streaks behind the text
      const smearEl = smearGhostRef.current;
      if (smearEl) {
        if (optics.smear > 0.01) {
          const smearStd = clamp(3.2 + optics.smear * 16, 2.5, 11.5);
          if (smearBlurNodeRef.current) {
            smearBlurNodeRef.current.setAttribute(
              'stdDeviation',
              `${smearStd.toFixed(2)} 0`
            );
          }
          const smearLag = 5.0 + optics.smear * 26;
          smearEl.style.filter = `url(#${smearFilterId})`;
          smearEl.style.opacity = optics.smear.toFixed(3);
          smearEl.style.transform = `translateX(${(optics.displayX - smearLag).toFixed(2)}px)${poseSuffix}`;
        } else {
          smearEl.style.opacity = '0';
          smearEl.style.filter = 'none';
        }
      }

      const smearFarEl = smearFarGhostRef.current;
      if (smearFarEl) {
        if (optics.smear > 0.01) {
          const smearFarStd = clamp(6.5 + optics.smear * 22, 5.0, 17.5);
          if (smearFarBlurNodeRef.current) {
            smearFarBlurNodeRef.current.setAttribute(
              'stdDeviation',
              `${smearFarStd.toFixed(2)} 0`
            );
          }
          const smearFarLag = 12.0 + optics.smear * 52;
          smearFarEl.style.filter = `url(#${smearFarFilterId})`;
          smearFarEl.style.opacity = (optics.smear * 0.64).toFixed(3);
          smearFarEl.style.transform = `translateX(${(optics.displayX - smearFarLag).toFixed(2)}px)${poseSuffix}`;
        } else {
          smearFarEl.style.opacity = '0';
          smearFarEl.style.filter = 'none';
        }
      }

      // 2. Long-lagging deep cobalt nitro echo afterimage
      const echoEl = nitroEchoGhostRef.current;
      if (echoEl) {
        if (optics.echo > 0.01) {
          const echoStd = clamp(6.0 + optics.echo * 36, 4.5, 18.0);
          if (echoBlurNodeRef.current) {
            echoBlurNodeRef.current.setAttribute(
              'stdDeviation',
              `${echoStd.toFixed(2)} 0`
            );
          }
          const echoLag = 14.0 + optics.echo * 90;
          echoEl.style.filter = `url(#${echoFilterId})`;
          echoEl.style.opacity = optics.echo.toFixed(3);
          echoEl.style.transform = `translateX(${(optics.displayX - echoLag).toFixed(2)}px)${poseSuffix}`;
        } else {
          echoEl.style.opacity = '0';
          echoEl.style.filter = 'none';
        }
      }

      // 3. Dual-channel electric blue & cyan-plasma nitro optical refraction
      const deepGhost = nitroDeepGhostRef.current;
      const cyanGhost = nitroCyanGhostRef.current;
      if (deepGhost && cyanGhost) {
        if (optics.aberration > 0.03) {
          const opticStd = clamp(1.8 + optics.aberration * 1.35, 1.5, 12.5);
          if (opticBlurNodeRef.current) {
            opticBlurNodeRef.current.setAttribute(
              'stdDeviation',
              `${opticStd.toFixed(2)} 0`
            );
          }
          const microPulse = isHoveredRef.current
            ? Math.sin(now * 0.036) * 0.35
            : 0;
          const shift = optics.aberration + microPulse;
          const deepOpacity = clamp(optics.aberration * 0.1, 0, 0.58);
          const cyanOpacity = clamp(optics.aberration * 0.095, 0, 0.54);

          deepGhost.style.filter = `url(#${opticFilterId})`;
          deepGhost.style.opacity = deepOpacity.toFixed(3);
          deepGhost.style.transform = `translateX(${(optics.displayX - shift * 2.4).toFixed(2)}px)${poseSuffix}`;

          cyanGhost.style.filter = `url(#${opticFilterId})`;
          cyanGhost.style.opacity = cyanOpacity.toFixed(3);
          cyanGhost.style.transform = `translateX(${(optics.displayX - shift * 1.25).toFixed(2)}px)${poseSuffix}`;
        } else {
          deepGhost.style.opacity = '0';
          deepGhost.style.filter = 'none';
          cyanGhost.style.opacity = '0';
          cyanGhost.style.filter = 'none';
        }
      }

      // Continuous high-pressure nitro slipstream emission while hovered/focused
      if (isHoveredRef.current && now - lastTrailEmitRef.current > 22) {
        lastTrailEmitRef.current = now;
        spawnTrail(metrics.textWidth, metrics.textHeight, false);
        spawnTrail(metrics.textWidth, metrics.textHeight, false);
        if (Math.random() < 0.75) {
          spawnTrail(metrics.textWidth, metrics.textHeight, false);
        }
      }

      if (isHoveredRef.current && now - lastSmokeEmitRef.current > 80) {
        lastSmokeEmitRef.current = now;
        if (Math.random() < 0.85) {
          spawnSmoke(metrics.textWidth, metrics.textHeight, false);
        }
      }

      ctx.save();
      ctx.setTransform(metrics.dpr, 0, 0, metrics.dpr, 0, 0);
      ctx.clearRect(0, 0, metrics.width, metrics.height);

      // 1. Render wispy cryogenic slate-blue exhaust mist behind the jet
      const stamps = getSmokeStamps();
      const nextSmoke: SmokeWisp[] = [];
      for (const wisp of smokeRef.current) {
        wisp.age += dt;
        if (wisp.age >= wisp.life) continue;

        const progress = wisp.age / wisp.life;
        wisp.x += wisp.vx * dt;
        wisp.y += wisp.vy * dt;
        wisp.vx *= Math.pow(0.935, dt);

        const curlWave =
          Math.sin(wisp.age * wisp.turbFreq + wisp.turbPhase) * 0.036;
        wisp.vy += (wisp.wakeSign * 0.014 + curlWave) * dt;
        wisp.vy *= Math.pow(0.968, dt);

        wisp.rotation += wisp.angularVel * dt;
        const expandRate = 1 - Math.pow(0.94, dt);
        wisp.scaleX += (wisp.targetScaleX - wisp.scaleX) * expandRate;
        wisp.scaleY += (wisp.targetScaleY - wisp.scaleY) * expandRate;

        const fadeIn = progress < 0.14 ? Math.sin((progress / 0.14) * (Math.PI * 0.5)) : 1;
        const fadeOut = Math.pow(clamp(1 - (progress - 0.14) / 0.86, 0, 1), 1.75);
        const wispAlpha = wisp.alpha * fadeIn * fadeOut;

        if (wispAlpha > 0.002) {
          const stamp = stamps[wisp.stampIdx % stamps.length];
          ctx.save();
          ctx.translate(wisp.x, wisp.y);
          ctx.rotate(wisp.rotation);
          ctx.scale(wisp.scaleX, wisp.scaleY);
          ctx.globalAlpha = wispAlpha;
          ctx.drawImage(
            stamp,
            -SMOKE_STAMP_DRAW_W * 0.5,
            -SMOKE_STAMP_DRAW_H * 0.5,
            SMOKE_STAMP_DRAW_W,
            SMOKE_STAMP_DRAW_H
          );
          ctx.restore();
        }

        nextSmoke.push(wisp);
      }
      smokeRef.current = nextSmoke;

      // 2. Render focused horizontal blue nitro thrust plume behind the text
      drawNitroJetPlume(
        ctx,
        metrics.textWidth,
        metrics.textHeight,
        optics.displayX,
        optics.jet
      );

      // 3. Advance and render supersonic blue nitro tapered racing trails
      const nextTrails: RacingTrail[] = [];
      const stretchDecay = 1 - Math.pow(0.87, dt);

      for (const trail of trailsRef.current) {
        trail.age += dt;
        if (trail.age >= trail.life) continue;

        const progress = trail.age / trail.life;
        const turbGain = 0.22 + progress * 1.08;

        const tail = trail.points[0];
        const nextTailX = tail.x + trail.tailVx * dt;
        const nextTailY = tail.y + trail.tailVy * dt;

        trail.tailVx += (trail.headVx - trail.tailVx) * stretchDecay;
        const wave =
          Math.sin(trail.age * trail.waveFreq + trail.wavePhase) *
          trail.waveAmp *
          turbGain;
        trail.tailVy += (trail.curlAccel * progress + wave * 0.1) * dt;
        trail.tailVy *= Math.pow(0.955, dt);

        const count = trail.points.length;
        for (let i = 0; i < count; i += 1) {
          const u = i / Math.max(1, count - 1);
          const pt = trail.points[i];
          pt.x += trail.headVx * dt * (0.35 + 0.65 * u);
          pt.y += (trail.headVy * u + wave * (1 - u) * 0.08) * dt;
        }

        trail.points.unshift({ x: nextTailX, y: nextTailY });
        if (trail.points.length > 40) {
          trail.points.pop();
        }

        const fadeIn = progress < 0.07 ? progress / 0.07 : 1;
        const fadeOut = Math.pow(1 - progress, 1.25);
        const alpha = trail.alpha * fadeIn * fadeOut;

        if (alpha > 0.008) {
          if (trail.layer === 'deepBlur') {
            drawTaperedRibbon(ctx, trail, alpha * 0.48, 2.05);
            drawTaperedRibbon(ctx, trail, alpha, 1.0);
          } else {
            // Saturated cobalt outer sheath so bright cyan cores pop on white
            if (trail.layer === 'midCore') {
              drawTaperedRibbon(ctx, trail, alpha * 0.26, 1.8);
            }
            drawTaperedRibbon(ctx, trail, alpha, 1.0);
          }
        }

        nextTrails.push(trail);
      }
      trailsRef.current = nextTrails;

      // 4. Soft boundary feathering so trails and mist never clip sharply at canvas edges
      ctx.globalCompositeOperation = 'destination-out';
      const leftFeather = ctx.createLinearGradient(0, 0, 44, 0);
      leftFeather.addColorStop(0, 'rgba(0, 0, 0, 1)');
      leftFeather.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = leftFeather;
      ctx.fillRect(0, 0, 44, metrics.height);

      const topFeather = ctx.createLinearGradient(0, 0, 0, 18);
      topFeather.addColorStop(0, 'rgba(0, 0, 0, 1)');
      topFeather.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = topFeather;
      ctx.fillRect(0, 0, metrics.width, 18);

      const bottomFeather = ctx.createLinearGradient(
        0,
        metrics.height - 18,
        0,
        metrics.height
      );
      bottomFeather.addColorStop(0, 'rgba(0, 0, 0, 0)');
      bottomFeather.addColorStop(1, 'rgba(0, 0, 0, 1)');
      ctx.fillStyle = bottomFeather;
      ctx.fillRect(0, metrics.height - 18, metrics.width, 18);

      ctx.restore();

      const opticsActive =
        optics.current > 0.02 ||
        optics.aberration > 0.02 ||
        optics.smear > 0.01 ||
        optics.echo > 0.01 ||
        optics.jet > 0.01 ||
        launch.active;

      if (
        isHoveredRef.current ||
        trailsRef.current.length > 0 ||
        smokeRef.current.length > 0 ||
        opticsActive
      ) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        lastFrameTimeRef.current = 0;
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [
    echoFilterId,
    filterId,
    opticFilterId,
    smearFarFilterId,
    smearFilterId,
    spawnSmoke,
    spawnTrail,
    syncCanvasSize,
  ]);

  const triggerLaunch = useCallback(
    (sustainHover = false) => {
      if (
        reducedMotionRef.current ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        return;
      }

      const now = performance.now();
      launchStateRef.current = {
        active: true,
        startTime: now,
        sustainHover,
        followThroughEmitted: 0,
      };

      blurStateRef.current.current = Math.max(blurStateRef.current.current, 7.2);
      blurStateRef.current.aberration = Math.max(
        blurStateRef.current.aberration,
        6.8
      );
      blurStateRef.current.smear = Math.max(blurStateRef.current.smear, 0.48);
      blurStateRef.current.echo = Math.max(blurStateRef.current.echo, 0.30);
      blurStateRef.current.jet = Math.max(blurStateRef.current.jet, 0.95);

      const metrics = syncCanvasSize();
      if (metrics) {
        for (let i = 0; i < 32; i += 1) {
          spawnTrail(metrics.textWidth, metrics.textHeight, true);
        }
        for (let i = 0; i < 8; i += 1) {
          spawnSmoke(metrics.textWidth, metrics.textHeight, true);
        }
        startLoop();
      }

      const textEl = textRef.current;
      if (textEl) {
        textEl.animate(
          [
            { transform: 'translateX(0px) skewX(0deg) scaleX(1)' },
            {
              transform: `translateX(${LAUNCH_ANTICIPATION_X}px) skewX(2.4deg) scaleX(0.985)`,
              offset: 0.14,
            },
            {
              transform: `translateX(${LAUNCH_PEAK_X}px) skewX(-6.5deg) scaleX(1.035)`,
              offset: 0.42,
            },
            {
              transform: sustainHover
                ? `translateX(${HOVER_SETTLE_X}px) skewX(0deg) scaleX(1)`
                : 'translateX(0px) skewX(0deg) scaleX(1)',
            },
          ],
          {
            duration: LAUNCH_DURATION_MS,
            easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
          }
        );
      }
    },
    [spawnSmoke, spawnTrail, startLoop, syncCanvasSize]
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = mediaQuery.matches;
    setReducedMotion(mediaQuery.matches);

    const handleMotionChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
      setReducedMotion(e.matches);
      if (e.matches) {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        lastFrameTimeRef.current = 0;
        trailsRef.current = [];
        smokeRef.current = [];
        launchStateRef.current.active = false;
        blurStateRef.current = {
          current: 0,
          target: 0,
          aberration: 0,
          targetAberration: 0,
          smear: 0,
          targetSmear: 0,
          echo: 0,
          targetEcho: 0,
          jet: 0,
          targetJet: 0,
          displayX: 0,
          displaySkew: 0,
          displayScaleX: 1,
        };
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (canvas && ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
        if (textRef.current) textRef.current.style.filter = 'none';
        if (smearGhostRef.current) {
          smearGhostRef.current.style.opacity = '0';
          smearGhostRef.current.style.filter = 'none';
        }
        if (smearFarGhostRef.current) {
          smearFarGhostRef.current.style.opacity = '0';
          smearFarGhostRef.current.style.filter = 'none';
        }
        if (nitroEchoGhostRef.current) {
          nitroEchoGhostRef.current.style.opacity = '0';
          nitroEchoGhostRef.current.style.filter = 'none';
        }
        if (nitroDeepGhostRef.current) {
          nitroDeepGhostRef.current.style.opacity = '0';
          nitroDeepGhostRef.current.style.filter = 'none';
        }
        if (nitroCyanGhostRef.current) {
          nitroCyanGhostRef.current.style.opacity = '0';
          nitroCyanGhostRef.current.style.filter = 'none';
        }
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
      {/* Horizontal directional motion-blur SVG filters */}
      <svg aria-hidden="true" className="absolute w-0 h-0 overflow-hidden pointer-events-none">
        <defs>
          <filter id={filterId} x="-50%" y="-20%" width="200%" height="140%">
            <feGaussianBlur ref={blurNodeRef} in="SourceGraphic" stdDeviation="0 0" />
          </filter>
          <filter id={smearFilterId} x="-50%" y="-20%" width="200%" height="140%">
            <feGaussianBlur ref={smearBlurNodeRef} in="SourceGraphic" stdDeviation="0 0" />
          </filter>
          <filter id={smearFarFilterId} x="-55%" y="-20%" width="210%" height="140%">
            <feGaussianBlur ref={smearFarBlurNodeRef} in="SourceGraphic" stdDeviation="0 0" />
          </filter>
          <filter id={opticFilterId} x="-50%" y="-20%" width="200%" height="140%">
            <feGaussianBlur ref={opticBlurNodeRef} in="SourceGraphic" stdDeviation="0 0" />
          </filter>
          <filter id={echoFilterId} x="-55%" y="-20%" width="210%" height="140%">
            <feGaussianBlur ref={echoBlurNodeRef} in="SourceGraphic" stdDeviation="0 0" />
          </filter>
        </defs>
      </svg>

      {/* Blue nitro boost trails & cryogenic mist canvas rendered behind the text */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute z-0"
        style={{
          left: -CANVAS_PAD_LEFT,
          top: -CANVAS_PAD_TOP,
        }}
      />

      {/* Long-lagging deep cobalt nitro echo afterimage */}
      <span
        ref={nitroEchoGhostRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 font-semibold text-[#1741CC] opacity-0 mix-blend-multiply select-none"
      >
        {children}
      </span>

      {/* Dual-tap directional horizontal ink smear streaks */}
      <span
        ref={smearFarGhostRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 font-semibold text-[var(--text-emphasis)] opacity-0 select-none"
      >
        {children}
      </span>
      <span
        ref={smearGhostRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 font-semibold text-[var(--text-emphasis)] opacity-0 select-none"
      >
        {children}
      </span>

      {/* Electric cobalt & cyan-plasma nitro motion trails */}
      <span
        ref={nitroDeepGhostRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 font-semibold text-[#245BFF] opacity-0 mix-blend-multiply select-none"
      >
        {children}
      </span>
      <span
        ref={nitroCyanGhostRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 font-semibold text-[#0099FF] opacity-0 mix-blend-multiply select-none"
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
              ? `translateX(${HOVER_SETTLE_X}px)`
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
