import {
  POND_LOGICAL_HEIGHT,
  POND_LOGICAL_WIDTH,
  type PondBounds,
  type Vec2,
  createPondBounds,
  isPointInPolygon,
  sampleSafePondPoint,
  signedShorelineDistance,
  traceSmoothPondPath,
} from './pondGeometry';

interface KoiSpec {
  src: string;
  length: number;
  cruiseSpeed: number;
  baseDepth: number; // 0 = deeper under wash, 1 = closer to surface
  startNorm: readonly [number, number];
  startAngle: number;
  wanderFreqA: number;
  wanderFreqB: number;
  phaseOffset: number;
}

const KOI_SPECS: readonly KoiSpec[] = [
  {
    src: '/images/pond/koi-1.webp',
    length: 112,
    cruiseSpeed: 22,
    baseDepth: 0.25,
    startNorm: [0.39, 0.54],
    startAngle: -0.35,
    wanderFreqA: 0.31,
    wanderFreqB: 0.17,
    phaseOffset: 0.4,
  },
  {
    src: '/images/pond/koi-2.webp',
    length: 106,
    cruiseSpeed: 19,
    baseDepth: 0.32,
    startNorm: [0.61, 0.43],
    startAngle: 2.55,
    wanderFreqA: 0.27,
    wanderFreqB: 0.19,
    phaseOffset: 2.1,
  },
  {
    src: '/images/pond/koi-3.webp',
    length: 98,
    cruiseSpeed: 24,
    baseDepth: 0.18,
    startNorm: [0.29, 0.56],
    startAngle: 0.52,
    wanderFreqA: 0.35,
    wanderFreqB: 0.21,
    phaseOffset: 3.9,
  },
  {
    src: '/images/pond/koi-4.webp',
    length: 102,
    cruiseSpeed: 18,
    baseDepth: 0.28,
    startNorm: [0.53, 0.65],
    startAngle: -2.25,
    wanderFreqA: 0.24,
    wanderFreqB: 0.15,
    phaseOffset: 5.2,
  },
];

interface WakeSample {
  x: number;
  y: number;
  age: number;
  maxAge: number;
}

interface KoiAgent {
  spec: KoiSpec;
  img: HTMLImageElement | null;
  shadow: HTMLCanvasElement | null;
  x: number;
  y: number;
  angle: number;
  speed: number;
  turnRate: number;
  smoothedBend: number;
  swimPhase: number;
  surfaceFactor: number;
  wanderTime: number;
  glideTimer: number;
  glideDuration: number;
  isGliding: boolean;
  eatCooldown: number;
  rippleCooldown: number;
  wakeCooldown: number;
  wake: WakeSample[];
  biasSeed: number;
}

interface Ripple {
  x: number;
  y: number;
  age: number;
  duration: number;
  maxRadius: number;
  maxAlpha: number;
  seedA: number;
  seedB: number;
  rings: number;
}

interface PelletColor {
  fill: string;
  rim: string;
}

interface FoodPellet {
  x: number;
  y: number;
  z: number; // height above water; >0 falling, 0 floating
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  radius: number;
  state: 'falling' | 'floating' | 'dry';
  color: PelletColor;
}

export interface PondController {
  destroy: () => void;
}

export interface PondElements {
  garden: HTMLElement;
  scene: HTMLElement;
  canvas: HTMLCanvasElement;
  tinButton: HTMLButtonElement;
  tinShadow: HTMLElement;
  hintEl: HTMLElement | null;
  statusEl: HTMLElement | null;
}

const MAX_RIPPLES = 24;
const MAX_PELLETS = 28;
const KOI_SLICES = 14;
const PELLET_COLORS: readonly PelletColor[] = [
  { fill: '#C85A4A', rim: 'rgba(122, 46, 36, 0.50)' }, // muted red
  { fill: '#D9AD4E', rim: 'rgba(136, 98, 28, 0.50)' }, // warm yellow
  { fill: '#638BAE', rim: 'rgba(54, 82, 110, 0.50)' }, // soft blue
  { fill: '#A87440', rim: 'rgba(90, 56, 26, 0.50)' },  // earthy brown
  { fill: '#6E9A69', rim: 'rgba(56, 86, 52, 0.50)' },  // sage green
  { fill: '#D47F8E', rim: 'rgba(128, 62, 76, 0.50)' }, // soft pink
];

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

/**
 * Generates a lightweight soft shadow sprite once per koi using downsampled bilinear blur,
 * avoiding runtime `ctx.filter` performance drops on Safari.
 */
function buildKoiShadow(img: HTMLImageElement): HTMLCanvasElement {
  const sw = Math.max(24, Math.round(img.naturalWidth * 0.25));
  const sh = Math.max(12, Math.round(img.naturalHeight * 0.25));
  const tiny = document.createElement('canvas');
  tiny.width = sw;
  tiny.height = sh;
  const tctx = tiny.getContext('2d');
  if (tctx) {
    tctx.drawImage(img, 0, 0, sw, sh);
    tctx.globalCompositeOperation = 'source-in';
    tctx.fillStyle = 'rgba(20, 44, 42, 0.82)';
    tctx.fillRect(0, 0, sw, sh);
  }

  const out = document.createElement('canvas');
  out.width = Math.max(48, Math.round(img.naturalWidth * 0.5));
  out.height = Math.max(24, Math.round(img.naturalHeight * 0.5));
  const octx = out.getContext('2d');
  if (octx) {
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(tiny, 0, 0, out.width, out.height);
  }
  return out;
}

export function initWatercolorPond(els: PondElements): PondController {
  const { garden, scene, canvas, tinButton, tinShadow, hintEl, statusEl } = els;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) {
    return { destroy: () => {} };
  }

  const bounds: PondBounds = createPondBounds(POND_LOGICAL_WIDTH, POND_LOGICAL_HEIGHT);
  const scratchNormal: Vec2 = { x: 0, y: 0 };

  let waterWashImg: HTMLImageElement | null = null;
  const fishList: KoiAgent[] = KOI_SPECS.map((spec, idx) => ({
    spec,
    img: null,
    shadow: null,
    x: spec.startNorm[0] * bounds.width,
    y: spec.startNorm[1] * bounds.height,
    angle: spec.startAngle,
    speed: spec.cruiseSpeed,
    turnRate: 0,
    smoothedBend: (idx % 2 === 0 ? 1 : -1) * 0.18,
    swimPhase: spec.phaseOffset,
    surfaceFactor: spec.baseDepth,
    wanderTime: idx * 3.7,
    glideTimer: 2 + idx * 1.4,
    glideDuration: 2.2,
    isGliding: false,
    eatCooldown: 0,
    rippleCooldown: 1.5 + idx * 0.9,
    wakeCooldown: 0,
    wake: [],
    biasSeed: idx * 1.618,
  }));

  const ripples: Ripple[] = [];
  const pellets: FoodPellet[] = [];

  // Canvas viewport sizing
  let cssWidth = Math.max(1, scene.clientWidth);
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let scaleToLogical = cssWidth / POND_LOGICAL_WIDTH;

  // Animation loop & environment state
  let destroyed = false;
  let rafId = 0;
  let lastTime = 0;
  let elapsedTime = 0;
  let isVisible = true;
  let isTabVisible = typeof document !== 'undefined' ? !document.hidden : true;
  let hasReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let ambientRippleTimer = 2.4;
  let reducedMotionBurstUntil = 0;

  // Interactive tin state
  let activePointerId: number | null = null;
  let dragStartClientX = 0;
  let dragStartClientY = 0;
  let dragStartOffX = 0;
  let dragStartOffY = 0;
  let maxDragTravel = 0;
  let dragStartTime = 0;
  let lastMoveTime = 0;
  let lastMoveX = 0;
  let lastMoveY = 0;
  let releaseVelX = 0;
  let releaseVelY = 0;

  let tinX = 0;
  let tinY = 0;
  let tinVx = 0;
  let tinVy = 0;
  let tinTilt = 0;
  let tinTiltVel = 0;
  let tinLift = 0;
  let tinLiftVel = 0;
  let isReturning = false;
  let isArmed = false;
  let armedAutoDismissTimer: number | null = null;
  let reducedClearTimer: number | null = null;
  let keyboardPourUntil = 0;
  let sprinkleTimer = 0;
  let pelletColorCursor = Math.floor(Math.random() * PELLET_COLORS.length);
  let hasInteractedOnce = false;

  let hoverFoodPoint: Vec2 | null = null;
  let cachedCanvasRect: DOMRect | null = null;
  let cachedTinRestCenter: Vec2 | null = null;

  // Canvas tap tracking (ignore scroll gestures)
  let pondPointerId: number | null = null;
  let pondDownX = 0;
  let pondDownY = 0;

  const announce = (msg: string) => {
    if (statusEl) {
      statusEl.textContent = '';
      // Next tick ensures screen readers always announce repeated feeds
      window.setTimeout(() => {
        if (!destroyed && statusEl) statusEl.textContent = msg;
      }, 20);
    }
  };

  const markInteracted = () => {
    if (!hasInteractedOnce) {
      hasInteractedOnce = true;
      hintEl?.classList.add('is-discovered');
    }
  };

  const spawnRipple = (
    x: number,
    y: number,
    maxRadius: number,
    maxAlpha: number,
    duration = 2.1,
    rings = 2
  ) => {
    if (ripples.length >= MAX_RIPPLES) {
      ripples.shift();
    }
    ripples.push({
      x,
      y,
      age: 0,
      duration,
      maxRadius,
      maxAlpha,
      seedA: Math.random() * Math.PI * 2,
      seedB: Math.random() * Math.PI * 2,
      rings,
    });
  };

  const spawnPellet = (
    x: number,
    y: number,
    initialZ: number,
    vx = 0,
    vy = 0
  ) => {
    if (pellets.length >= MAX_PELLETS) {
      // Remove oldest pellet cleanly
      pellets.shift();
    }
    const isFalling = initialZ > 0;
    const colorIdx = (pelletColorCursor + Math.floor(Math.random() * 2)) % PELLET_COLORS.length;
    pelletColorCursor = (pelletColorCursor + 1) % PELLET_COLORS.length;
    pellets.push({
      x,
      y,
      z: initialZ,
      vx,
      vy,
      vz: 0,
      age: 0,
      maxAge: 16 + Math.random() * 5,
      radius: 2.5 + Math.random() * 1.2,
      state: isFalling ? 'falling' : isPointInPolygon(x, y, bounds.polygon) ? 'floating' : 'dry',
      color: PELLET_COLORS[colorIdx],
    });
  };

  const sprinklePinchAt = (px: number, py: number, count = 4) => {
    markInteracted();
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spread = 5 + Math.random() * 18;
      const tx = px + Math.cos(ang) * spread;
      const ty = py + Math.sin(ang) * spread;
      if (hasReducedMotion) {
        if (isPointInPolygon(tx, ty, bounds.polygon)) {
          spawnPellet(tx, ty, 0, 0, 0);
        }
      } else {
        spawnPellet(
          tx,
          ty,
          16 + i * 4 + Math.random() * 6,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 10
        );
      }
    }
    if (hasReducedMotion) {
      spawnRipple(px, py, 34, 0.24, 0.9, 2);
      reducedMotionBurstUntil = performance.now() + 950;
      if (reducedClearTimer !== null) window.clearTimeout(reducedClearTimer);
      reducedClearTimer = window.setTimeout(() => {
        reducedClearTimer = null;
        if (!destroyed && hasReducedMotion) {
          pellets.length = 0;
          renderFrame(elapsedTime);
        }
      }, 4500);
      startLoop();
    }
  };

  const clientToPond = (clientX: number, clientY: number): Vec2 => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: bounds.center.x, y: bounds.center.y };
    return {
      x: ((clientX - rect.left) / rect.width) * POND_LOGICAL_WIDTH,
      y: ((clientY - rect.top) / rect.height) * POND_LOGICAL_HEIGHT,
    };
  };

  const isPondOrNearPond = (px: number, py: number, margin = 26): boolean => {
    return signedShorelineDistance(px, py, bounds, scratchNormal) >= -margin;
  };

  const syncTinTransform = () => {
    const atRest =
      activePointerId === null &&
      !isReturning &&
      !isArmed &&
      performance.now() > keyboardPourUntil &&
      Math.abs(tinX) < 0.15 &&
      Math.abs(tinY) < 0.15 &&
      Math.abs(tinTilt) < 0.15 &&
      Math.abs(tinLift) < 0.01;

    if (atRest) {
      tinButton.classList.remove('is-js-animating');
      tinButton.style.transform = '';
      tinShadow.style.transform = '';
      tinShadow.style.opacity = '';
      return;
    }

    tinButton.classList.add('is-js-animating');
    const scale = 1 + tinLift * 0.065;
    tinButton.style.transform = `translate3d(${tinX.toFixed(2)}px, ${(tinY - tinLift * 4).toFixed(2)}px, 0) rotate(${tinTilt.toFixed(2)}deg) scale(${scale.toFixed(4)})`;

    const shadowDx = tinX + tinLift * 7;
    const shadowDy = tinY + tinLift * 13;
    const shadowScale = 1 + tinLift * 0.14;
    const shadowAlpha = Math.max(0.08, 0.22 - tinLift * 0.10);
    tinShadow.style.transform = `translate3d(${shadowDx.toFixed(2)}px, ${shadowDy.toFixed(2)}px, 0) scale(${shadowScale.toFixed(3)})`;
    tinShadow.style.opacity = shadowAlpha.toFixed(3);
  };

  const setArmed = (next: boolean) => {
    isArmed = next;
    tinButton.setAttribute('aria-pressed', String(next));
    garden.toggleAttribute('data-food-armed', next);
    if (armedAutoDismissTimer !== null) {
      window.clearTimeout(armedAutoDismissTimer);
      armedAutoDismissTimer = null;
    }
    if (next) {
      markInteracted();
      announce('Food selected. Tap or click anywhere on the pond to sprinkle food.');
      armedAutoDismissTimer = window.setTimeout(() => {
        setArmed(false);
      }, 6500);
      startLoop();
    } else {
      isReturning = true;
      startLoop();
    }
  };

  const fitCanvas = () => {
    const rect = scene.getBoundingClientRect();
    cssWidth = Math.max(1, rect.width || scene.clientWidth || 480);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const backingW = Math.min(1360, Math.max(200, Math.round(cssWidth * dpr)));
    const backingH = Math.round(backingW / (POND_LOGICAL_WIDTH / POND_LOGICAL_HEIGHT));
    if (canvas.width !== backingW || canvas.height !== backingH) {
      canvas.width = backingW;
      canvas.height = backingH;
    }
    scaleToLogical = backingW / POND_LOGICAL_WIDTH;
    renderFrame(0);
  };

  const updateFish = (dt: number) => {
    // Collect active floating pellets
    const floatingPellets = pellets.filter((p) => p.state === 'floating');

    for (let i = 0; i < fishList.length; i++) {
      const f = fishList[i];
      f.wanderTime += dt;
      if (f.eatCooldown > 0) f.eatCooldown = Math.max(0, f.eatCooldown - dt);
      if (f.rippleCooldown > 0) f.rippleCooldown -= dt;
      if (f.wakeCooldown > 0) f.wakeCooldown -= dt;

      // Occasional natural glide pause / cruise variation
      f.glideTimer -= dt;
      if (f.glideTimer <= 0) {
        f.isGliding = !f.isGliding;
        f.glideDuration = f.isGliding ? 1.4 + Math.random() * 1.9 : 5.5 + Math.random() * 5.0;
        f.glideTimer = f.glideDuration;
      }

      // 1. Base organic wander steering
      const wander =
        Math.sin(f.wanderTime * f.spec.wanderFreqA + f.biasSeed) * 0.42 +
        Math.cos(f.wanderTime * f.spec.wanderFreqB * 1.37 - f.biasSeed) * 0.28;
      let desiredDirX = Math.cos(f.angle + wander * 0.55);
      let desiredDirY = Math.sin(f.angle + wander * 0.55);
      let targetSpeed = f.spec.cruiseSpeed * (f.isGliding ? 0.45 : 1.0);
      let targetSurface = f.spec.baseDepth;

      // 2. Food pellet attraction (if not just ate)
      let chosenPellet: FoodPellet | null = null;
      let chosenDist = Infinity;
      const snoutOffset = f.spec.length * 0.34;
      const snoutX = f.x + Math.cos(f.angle) * snoutOffset;
      const snoutY = f.y + Math.sin(f.angle) * snoutOffset;

      if (floatingPellets.length > 0 && f.eatCooldown <= 0) {
        for (let pIdx = 0; pIdx < floatingPellets.length; pIdx++) {
          const p = floatingPellets[pIdx];
          const dx = p.x - snoutX;
          const dy = p.y - snoutY;
          const d = Math.hypot(dx, dy);
          // Slight individual preference weight so fish naturally divide pellets
          const score = d + ((pIdx + i) % 3) * 14;
          if (d < 360 && score < chosenDist) {
            chosenDist = score;
            chosenPellet = p;
          }
        }
      }

      if (chosenPellet) {
        const dx = chosenPellet.x - snoutX;
        const dy = chosenPellet.y - snoutY;
        const realDist = Math.hypot(dx, dy) || 1;
        desiredDirX = dx / realDist;
        desiredDirY = dy / realDist;

        // Approach briskly when far, gently decelerate as snout nears the floating crumb
        if (realDist < 72) {
          const arriveFactor = clamp(realDist / 72, 0.42, 1);
          targetSpeed = f.spec.cruiseSpeed * (0.58 + 0.65 * arriveFactor);
        } else {
          targetSpeed = f.spec.cruiseSpeed * 1.48;
        }
        targetSurface = clamp(1 - realDist / 240, f.spec.baseDepth, 0.96);

        if (realDist < 15) {
          // Consume pellet with delicate surface sip ripple
          chosenPellet.state = 'dry';
          chosenPellet.age = chosenPellet.maxAge;
          const pIndex = pellets.indexOf(chosenPellet);
          if (pIndex >= 0) pellets.splice(pIndex, 1);

          spawnRipple(chosenPellet.x, chosenPellet.y, 26 + Math.random() * 10, 0.28, 1.9, 2);
          f.eatCooldown = 0.65 + Math.random() * 0.35;
        }
      } else if (hoverFoodPoint && isPointInPolygon(hoverFoodPoint.x, hoverFoodPoint.y, bounds.polygon)) {
        // Gentle curiosity drift when pointer holds food over the pond
        const dx = hoverFoodPoint.x - f.x;
        const dy = hoverFoodPoint.y - f.y;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist < 320 && dist > 38) {
          desiredDirX = desiredDirX * 0.72 + (dx / dist) * 0.28;
          desiredDirY = desiredDirY * 0.72 + (dy / dist) * 0.28;
          targetSpeed = f.spec.cruiseSpeed * 1.08;
          targetSurface = Math.max(targetSurface, 0.48);
        }
      }

      // 3. Soft separation between fish so they pass peacefully
      for (let j = 0; j < fishList.length; j++) {
        if (i === j) continue;
        const other = fishList[j];
        const dx = f.x - other.x;
        const dy = f.y - other.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.1 && d < 66) {
          const push = ((66 - d) / 66) * 0.55;
          desiredDirX += (dx / d) * push;
          desiredDirY += (dy / d) * push;
        }
      }

      // 4. Shoreline & rock avoidance (check slightly ahead of snout)
      const lookAhead = 34;
      const probeX = f.x + Math.cos(f.angle) * (snoutOffset + lookAhead);
      const probeY = f.y + Math.sin(f.angle) * (snoutOffset + lookAhead);
      const shoreDist = signedShorelineDistance(probeX, probeY, bounds, scratchNormal);
      if (shoreDist < 42) {
        const urgency = clamp((42 - shoreDist) / 42, 0, 1.35);
        // Blend inward normal + aligned tangent so the fish curves along banks cleanly
        const tx1 = -scratchNormal.y;
        const ty1 = scratchNormal.x;
        const dot1 = tx1 * Math.cos(f.angle) + ty1 * Math.sin(f.angle);
        const tangX = dot1 >= 0 ? tx1 : -tx1;
        const tangY = dot1 >= 0 ? ty1 : -ty1;
        desiredDirX += (scratchNormal.x * 1.45 + tangX * 0.65) * urgency * urgency * 2.2;
        desiredDirY += (scratchNormal.y * 1.45 + tangY * 0.65) * urgency * urgency * 2.2;
      }

      // Smoothly steer toward desired direction
      const targetAngle = Math.atan2(desiredDirY, desiredDirX);
      const angleDiff = wrapAngle(targetAngle - f.angle);
      const maxTurnRate = chosenPellet ? 2.15 : 1.45;
      const desiredTurn = clamp(angleDiff * 2.4, -maxTurnRate, maxTurnRate);

      f.turnRate += (desiredTurn - f.turnRate) * clamp(dt * 4.5, 0, 1);
      f.angle = wrapAngle(f.angle + f.turnRate * dt);
      f.speed += (targetSpeed - f.speed) * clamp(dt * 2.6, 0, 1);
      f.surfaceFactor += (targetSurface - f.surfaceFactor) * clamp(dt * 2.2, 0, 1);

      f.x += Math.cos(f.angle) * f.speed * dt;
      f.y += Math.sin(f.angle) * f.speed * dt;

      // Hard safety boundary clamp so snout/body never enter stones
      const centerDist = signedShorelineDistance(f.x, f.y, bounds, scratchNormal);
      if (centerDist < 26) {
        const pushIn = 26 - centerDist;
        f.x += scratchNormal.x * pushIn;
        f.y += scratchNormal.y * pushIn;
      }

      // Spine curvature & swimming wave
      const normTurn = clamp(f.turnRate / 1.5, -1, 1);
      f.smoothedBend += (normTurn - f.smoothedBend) * clamp(dt * 5.0, 0, 1);
      const speedNorm = clamp(f.speed / 22, 0.35, 1.8);
      f.swimPhase += dt * (4.1 + speedNorm * 2.6);

      // Subtle trailing wake samples & occasional gentle fish ripple
      if (f.wakeCooldown <= 0) {
        f.wakeCooldown = 0.12;
        const tailX = f.x - Math.cos(f.angle) * (f.spec.length * 0.42);
        const tailY = f.y - Math.sin(f.angle) * (f.spec.length * 0.42);
        f.wake.push({ x: tailX, y: tailY, age: 0, maxAge: 1.45 });
        if (f.wake.length > 12) f.wake.shift();
      }
      for (let w = f.wake.length - 1; w >= 0; w--) {
        f.wake[w].age += dt;
        if (f.wake[w].age >= f.wake[w].maxAge) {
          f.wake.splice(w, 1);
        }
      }

      if (f.rippleCooldown <= 0 && (Math.abs(f.turnRate) > 0.65 || f.surfaceFactor > 0.58)) {
        f.rippleCooldown = 2.2 + Math.random() * 2.1;
        spawnRipple(
          f.x + Math.cos(f.angle) * (f.spec.length * 0.15),
          f.y + Math.sin(f.angle) * (f.spec.length * 0.15),
          22 + Math.random() * 10,
          0.13 + f.surfaceFactor * 0.05,
          2.0,
          2
        );
      }
    }
  };

  const updatePelletsAndRipples = (dt: number) => {
    for (let i = pellets.length - 1; i >= 0; i--) {
      const p = pellets[i];
      p.age += dt;

      if (p.state === 'falling') {
        p.vz += 340 * dt;
        p.z -= p.vz * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.z <= 0) {
          p.z = 0;
          if (isPointInPolygon(p.x, p.y, bounds.polygon)) {
            p.state = 'floating';
            p.vx *= 0.08;
            p.vy *= 0.08;
            spawnRipple(p.x, p.y, 20 + Math.random() * 8, 0.25, 1.7, 2);
          } else {
            p.state = 'dry';
            p.age = p.maxAge - 0.7;
          }
        }
      } else if (p.state === 'floating') {
        p.x += (p.vx + Math.sin(elapsedTime * 0.9 + i) * 1.4) * dt;
        p.y += (p.vy + Math.cos(elapsedTime * 0.8 + i * 1.3) * 1.0) * dt;
        p.vx *= Math.pow(0.2, dt);
        p.vy *= Math.pow(0.2, dt);
        if (p.age >= p.maxAge) {
          pellets.splice(i, 1);
        }
      } else if (p.age >= p.maxAge) {
        pellets.splice(i, 1);
      }
    }

    for (let i = ripples.length - 1; i >= 0; i--) {
      ripples[i].age += dt;
      if (ripples[i].age >= ripples[i].duration) {
        ripples.splice(i, 1);
      }
    }

    if (!hasReducedMotion) {
      ambientRippleTimer -= dt;
      if (ambientRippleTimer <= 0) {
        ambientRippleTimer = 3.2 + Math.random() * 3.4;
        const pt = sampleSafePondPoint(bounds, 56);
        spawnRipple(pt.x, pt.y, 26 + Math.random() * 14, 0.14, 2.5, 2);
      }
    }
  };

  const updateTinPhysics = (dt: number) => {
    const isActivelyHeld = activePointerId !== null;
    const isKeyboardTilting = performance.now() < keyboardPourUntil;

    if (isActivelyHeld) {
      // Check if tin is held above or right beside the pond water
      const rect = cachedCanvasRect || canvas.getBoundingClientRect();
      const restCenter = cachedTinRestCenter;
      let overPond = false;

      if (restCenter && rect.width > 0 && rect.height > 0) {
        const curClientX = restCenter.x + tinX;
        const curClientY = restCenter.y + tinY;
        const px = ((curClientX - rect.left) / rect.width) * POND_LOGICAL_WIDTH;
        const py = ((curClientY - rect.top) / rect.height) * POND_LOGICAL_HEIGHT;
        overPond = isPondOrNearPond(px, py, 30);

        if (overPond) {
          hoverFoodPoint = {
            x: clamp(px - 18, bounds.width * 0.18, bounds.width * 0.82),
            y: clamp(py + 14, bounds.height * 0.24, bounds.height * 0.80),
          };

          // Sprinkle small food pellets from the tilted lower-left rim of the tin
          sprinkleTimer -= dt;
          if (sprinkleTimer <= 0) {
            sprinkleTimer = 0.13 + Math.random() * 0.08;
            const spoutClientX = curClientX - 20;
            const spoutClientY = curClientY + 10;
            const sx = ((spoutClientX - rect.left) / rect.width) * POND_LOGICAL_WIDTH;
            const sy = ((spoutClientY - rect.top) / rect.height) * POND_LOGICAL_HEIGHT;
            const dropX = sx + (Math.random() - 0.5) * 24;
            const dropY = sy + 24 + (Math.random() - 0.5) * 18;
            spawnPellet(
              dropX,
              dropY,
              28 + Math.random() * 8,
              -12 + (Math.random() - 0.5) * 18,
              (Math.random() - 0.5) * 14
            );
          }
        } else {
          hoverFoodPoint = null;
        }
      }

      const targetTilt = overPond
        ? -30 + (hasReducedMotion ? 0 : Math.sin(elapsedTime * 11) * 3.5)
        : -9;
      const targetLift = 1;
      tinTilt += (targetTilt - tinTilt) * clamp(dt * 12, 0, 1);
      tinLift += (targetLift - tinLift) * clamp(dt * 14, 0, 1);
      syncTinTransform();
      return;
    }

    hoverFoodPoint = null;

    if (isReturning || isArmed || isKeyboardTilting) {
      const targetX = 0;
      const targetY = 0;
      const targetTilt = isKeyboardTilting ? -28 : isArmed ? -14 : 0;
      const targetLift = isKeyboardTilting ? 0.85 : isArmed ? 0.65 : 0;

      if (hasReducedMotion) {
        tinX = targetX;
        tinY = targetY;
        tinTilt = targetTilt;
        tinLift = targetLift;
        isReturning = false;
      } else {
        // Damped spring return back to resting spot (interruptible at any point)
        const stiffness = 185;
        const damping = 22;
        const ax = (targetX - tinX) * stiffness - tinVx * damping;
        const ay = (targetY - tinY) * stiffness - tinVy * damping;
        tinVx += ax * dt;
        tinVy += ay * dt;
        tinX += tinVx * dt;
        tinY += tinVy * dt;

        const aTilt = (targetTilt - tinTilt) * 210 - tinTiltVel * 23;
        tinTiltVel += aTilt * dt;
        tinTilt += tinTiltVel * dt;

        const aLift = (targetLift - tinLift) * 210 - tinLiftVel * 23;
        tinLiftVel += aLift * dt;
        tinLift += tinLiftVel * dt;

        if (
          !isArmed &&
          !isKeyboardTilting &&
          Math.hypot(tinX, tinY) < 0.18 &&
          Math.hypot(tinVx, tinVy) < 1.2 &&
          Math.abs(tinTilt) < 0.2 &&
          Math.abs(tinLift) < 0.015
        ) {
          tinX = 0;
          tinY = 0;
          tinVx = 0;
          tinVy = 0;
          tinTilt = 0;
          tinTiltVel = 0;
          tinLift = 0;
          tinLiftVel = 0;
          isReturning = false;
        }
      }
      syncTinTransform();
    }
  };

  const drawSpineKoi = (fish: KoiAgent) => {
    const img = fish.img;
    if (!img || !img.complete || img.naturalWidth === 0) return;

    const imgW = img.naturalWidth;
    const imgH = img.naturalHeight;
    const drawLen = fish.spec.length;
    const drawThick = drawLen * (imgH / imgW);
    const speedRatio = clamp(fish.speed / 22, 0.35, 1.7);
    const waveAmp = 2.4 + speedRatio * 2.5;
    const bendScale = fish.smoothedBend * 19;

    // 1. Soft underwater shadow offset slightly down-right
    if (fish.shadow) {
      const depthShift = 3.2 + (1 - fish.surfaceFactor) * 4.2;
      ctx.save();
      ctx.globalAlpha = 0.16 + (1 - fish.surfaceFactor) * 0.08;
      ctx.translate(fish.x + depthShift * 0.7, fish.y + depthShift);
      ctx.rotate(fish.angle);
      ctx.drawImage(
        fish.shadow,
        -drawLen * 0.55,
        -drawThick * 0.5,
        drawLen,
        drawThick
      );
      ctx.restore();
    }

    // 2. Segmented spine-deformed watercolor koi rendering
    ctx.save();
    ctx.globalAlpha = 0.84 + fish.surfaceFactor * 0.12;
    ctx.translate(fish.x, fish.y);
    ctx.rotate(fish.angle);

    const evalLateral = (u: number): number => {
      const tailFactor = Math.pow(1 - u, 1.55);
      const wave = Math.sin(fish.swimPhase - (1 - u) * 4.7) * waveAmp * tailFactor;
      const headBalance = Math.sin(fish.swimPhase) * 0.85 * u;
      const turnCurve = bendScale * ((u - 0.55) * (u - 0.55) - 0.12);
      return wave + headBalance + turnCurve;
    };

    for (let s = 0; s < KOI_SLICES; s++) {
      const u0 = s / KOI_SLICES;
      const u1 = (s + 1) / KOI_SLICES;
      const uMid = (u0 + u1) * 0.5;
      const sx = u0 * imgW;
      const sw = (u1 - u0) * imgW + (s < KOI_SLICES - 1 ? 0.8 : 0);
      const dw = (u1 - u0) * drawLen + (s < KOI_SLICES - 1 ? 0.75 : 0);

      const xLocal = (uMid - 0.55) * drawLen;
      const y0 = evalLateral(u0);
      const y1 = evalLateral(u1);
      const yMid = (y0 + y1) * 0.5;
      const segAngle = Math.atan2(y1 - y0, (u1 - u0) * drawLen);

      ctx.save();
      ctx.translate(xLocal, yMid);
      ctx.rotate(segAngle);
      ctx.drawImage(
        img,
        sx,
        0,
        sw,
        imgH,
        -dw * 0.5,
        -drawThick * 0.5,
        dw,
        drawThick
      );
      ctx.restore();
    }

    ctx.restore();
  };

  const drawOrganicRipple = (r: Ripple) => {
    const progress = clamp(r.age / r.duration, 0, 1);
    const fadeIn = clamp(r.age / 0.16, 0, 1);
    const fadeOut = Math.pow(1 - progress, 2.05);
    const baseAlpha = r.maxAlpha * fadeIn * fadeOut;
    if (baseAlpha <= 0.004) return;

    const segments = 24;
    for (let ring = 0; ring < r.rings; ring++) {
      const ringLag = ring * 0.18;
      const ringP = clamp((progress - ringLag) / (1 - ringLag), 0, 1);
      if (ringP <= 0) continue;

      const rad = 4 + r.maxRadius * Math.pow(ringP, 0.72);
      const ringAlpha = baseAlpha * (ring === 0 ? 1 : 0.62) * (1 - ringP * 0.35);
      if (ringAlpha <= 0.004) continue;

      // Inner delicate sky-cream highlight ring
      ctx.beginPath();
      for (let i = 0; i <= segments; i++) {
        const theta = (i / segments) * Math.PI * 2;
        const wobble =
          1 +
          0.036 * Math.sin(theta * 3 + r.seedA + ring) +
          0.022 * Math.cos(theta * 5 + r.seedB);
        const rx = r.x + Math.cos(theta) * rad * wobble;
        const ry = r.y + Math.sin(theta) * rad * wobble * 0.88;
        if (i === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      ctx.closePath();
      ctx.strokeStyle = `rgba(245, 250, 249, ${ringAlpha.toFixed(3)})`;
      ctx.lineWidth = 1.65 - ringP * 0.95;
      ctx.stroke();

      // Faint outer watercolor shadow ring
      ctx.strokeStyle = `rgba(56, 94, 92, ${(ringAlpha * 0.42).toFixed(3)})`;
      ctx.lineWidth = 0.85;
      ctx.stroke();
    }
  };

  const drawPellet = (p: FoodPellet) => {
    let alpha = 1;
    if (p.age > p.maxAge - 1.8) {
      alpha = clamp((p.maxAge - p.age) / 1.8, 0, 1);
    }
    if (alpha <= 0.02) return;

    ctx.save();
    // Subtle shadow underneath falling or floating crumb
    if (p.state === 'falling') {
      const shadowAlpha = 0.16 * clamp(1 - p.z / 44, 0.15, 1) * alpha;
      ctx.fillStyle = `rgba(38, 56, 54, ${shadowAlpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(p.x + 1, p.y + 1, p.radius * 0.9, p.radius * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.state === 'floating') {
      ctx.fillStyle = `rgba(32, 54, 52, ${(0.18 * alpha).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(p.x + 1.5, p.y + 2.2, p.radius * 0.95, p.radius * 0.75, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const drawY = p.y - p.z;
    ctx.globalAlpha = alpha * 0.94;
    ctx.fillStyle = p.color.fill;
    ctx.beginPath();
    ctx.ellipse(p.x, drawY, p.radius, p.radius * 0.85, 0.3, 0, Math.PI * 2);
    ctx.fill();

    // Soft pigment backrun rim & tiny warm highlight
    ctx.strokeStyle = p.color.rim;
    ctx.lineWidth = 0.75;
    ctx.stroke();

    ctx.fillStyle = 'rgba(244, 230, 200, 0.55)';
    ctx.beginPath();
    ctx.arc(p.x - p.radius * 0.25, drawY - p.radius * 0.25, p.radius * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const renderFrame = (timeSec: number) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scaleToLogical, 0, 0, scaleToLogical, 0, 0);

    // Clipped water interior pass
    ctx.save();
    traceSmoothPondPath(ctx, bounds.polygon);
    ctx.clip();

    // Layer 2: Slow, barely perceptible animated water wash beneath fish
    if (waterWashImg && waterWashImg.complete && waterWashImg.naturalWidth > 0) {
      const driftX1 = hasReducedMotion ? 0 : Math.sin(timeSec * 0.17) * 18;
      const driftY1 = hasReducedMotion ? 0 : Math.cos(timeSec * 0.13) * 9;
      ctx.save();
      ctx.globalAlpha = 0.18;
      ctx.drawImage(
        waterWashImg,
        bounds.width * 0.13 + driftX1,
        bounds.height * 0.18 + driftY1,
        bounds.width * 0.74,
        bounds.height * 0.68
      );
      ctx.restore();
    }

    // Layer 3a: Barely visible water wake trails left behind swimming koi
    for (let i = 0; i < fishList.length; i++) {
      const f = fishList[i];
      for (let w = 0; w < f.wake.length; w++) {
        const s = f.wake[w];
        const t = s.age / s.maxAge;
        const a = (1 - t) * (1 - t) * 0.055;
        if (a <= 0.004) continue;
        ctx.fillStyle = `rgba(232, 244, 242, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 4.5 + t * 8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Layer 3b: Moving watercolor koi fish
    for (let i = 0; i < fishList.length; i++) {
      drawSpineKoi(fishList[i]);
    }

    // Layer 4a: Translucent watercolor surface glaze wash OVER fish for genuine submersion
    if (waterWashImg && waterWashImg.complete && waterWashImg.naturalWidth > 0) {
      const driftX2 = hasReducedMotion ? 0 : Math.cos(timeSec * 0.14 + 1.1) * 16;
      const driftY2 = hasReducedMotion ? 0 : Math.sin(timeSec * 0.19 + 0.6) * 8;
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.translate(bounds.width * 0.5, bounds.height * 0.52);
      ctx.scale(-1, 1);
      ctx.drawImage(
        waterWashImg,
        -bounds.width * 0.37 + driftX2,
        -bounds.height * 0.35 + driftY2,
        bounds.width * 0.74,
        bounds.height * 0.68
      );
      ctx.restore();
    }

    // Delicate misty celadon glaze over the whole pond water + soft shoreline rim depth
    ctx.fillStyle = 'rgba(176, 206, 205, 0.15)';
    ctx.fillRect(0, 0, bounds.width, bounds.height);

    traceSmoothPondPath(ctx, bounds.polygon);
    ctx.strokeStyle = 'rgba(34, 64, 62, 0.14)';
    ctx.lineWidth = 10;
    ctx.stroke();

    // Layer 4b: Delicate expanding watercolor ripples
    for (let i = 0; i < ripples.length; i++) {
      drawOrganicRipple(ripples[i]);
    }

    // Layer 4c: Floating food crumbs on surface
    for (let i = 0; i < pellets.length; i++) {
      if (pellets[i].state !== 'falling') {
        drawPellet(pellets[i]);
      }
    }

    ctx.restore(); // End clipped pond water pass

    // Layer 5: Unclipped falling food crumbs dropping from tilted tin above water
    for (let i = 0; i < pellets.length; i++) {
      if (pellets[i].state === 'falling') {
        drawPellet(pellets[i]);
      }
    }
  };

  const shouldRunLoop = (): boolean => {
    if (destroyed || !isVisible || !isTabVisible) return false;
    if (!hasReducedMotion) return true;
    return (
      activePointerId !== null ||
      isReturning ||
      ripples.length > 0 ||
      performance.now() < reducedMotionBurstUntil
    );
  };

  const tick = (now: number) => {
    rafId = 0;
    if (!shouldRunLoop()) return;

    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 1 / 60;
    lastTime = now;
    elapsedTime += dt;

    if (!hasReducedMotion) {
      updateFish(dt);
    }
    updatePelletsAndRipples(dt);
    updateTinPhysics(dt);
    renderFrame(elapsedTime);

    if (shouldRunLoop()) {
      rafId = requestAnimationFrame(tick);
    }
  };

  const startLoop = () => {
    if (rafId !== 0 || !shouldRunLoop()) return;
    lastTime = 0;
    rafId = requestAnimationFrame(tick);
  };

  const stopLoop = () => {
    if (rafId !== 0) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  // Scroll prevention only while actively dragging the tin
  const blockWheelDuringDrag = (e: WheelEvent) => {
    if (activePointerId !== null) e.preventDefault();
  };
  const blockTouchMoveDuringDrag = (e: TouchEvent) => {
    if (activePointerId !== null) e.preventDefault();
  };

  const enableDragScrollLock = () => {
    garden.setAttribute('data-lenis-prevent', '');
    garden.setAttribute('data-dragging', 'true');
    tinButton.classList.add('is-dragging');
    window.addEventListener('wheel', blockWheelDuringDrag, { passive: false });
    window.addEventListener('touchmove', blockTouchMoveDuringDrag, { passive: false });
  };

  const disableDragScrollLock = () => {
    garden.removeAttribute('data-lenis-prevent');
    garden.removeAttribute('data-dragging');
    tinButton.classList.remove('is-dragging');
    window.removeEventListener('wheel', blockWheelDuringDrag);
    window.removeEventListener('touchmove', blockTouchMoveDuringDrag);
  };

  // Pointer handlers for the vintage food tin
  const onTinPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (activePointerId !== null) return; // Multi-touch protection

    activePointerId = e.pointerId;
    try {
      tinButton.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer ids
    }

    markInteracted();
    isReturning = false;
    if (tinX === 0 && tinY === 0 && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) {
      tinTilt = -4;
      tinLift = 0.35;
    }
    dragStartClientX = e.clientX;
    dragStartClientY = e.clientY;
    dragStartOffX = tinX;
    dragStartOffY = tinY;
    maxDragTravel = 0;
    dragStartTime = performance.now();
    lastMoveTime = dragStartTime;
    lastMoveX = tinX;
    lastMoveY = tinY;
    releaseVelX = 0;
    releaseVelY = 0;
    sprinkleTimer = 0.04;

    cachedCanvasRect = canvas.getBoundingClientRect();
    const tinRect = tinButton.getBoundingClientRect();
    cachedTinRestCenter = {
      x: tinRect.left + tinRect.width * 0.5 - tinX,
      y: tinRect.top + tinRect.height * 0.5 - tinY,
    };

    enableDragScrollLock();
    syncTinTransform();
    startLoop();
  };

  const onTinPointerMove = (e: PointerEvent) => {
    if (activePointerId !== e.pointerId) return;

    const dx = e.clientX - dragStartClientX;
    const dy = e.clientY - dragStartClientY;
    maxDragTravel = Math.max(maxDragTravel, Math.hypot(dx, dy));

    // Clamp drag bounds gently inside garden neighborhood
    const nextX = clamp(dragStartOffX + dx, -760, 140);
    const nextY = clamp(dragStartOffY + dy, -420, 140);

    const now = performance.now();
    const dtMove = Math.max(0.008, (now - lastMoveTime) / 1000);
    releaseVelX = clamp((nextX - lastMoveX) / dtMove, -1200, 1200);
    releaseVelY = clamp((nextY - lastMoveY) / dtMove, -1200, 1200);
    lastMoveX = nextX;
    lastMoveY = nextY;
    lastMoveTime = now;

    // 1:1 direct manipulation during drag
    tinX = nextX;
    tinY = nextY;
    syncTinTransform();
  };

  const finishTinDrag = (e: PointerEvent) => {
    if (activePointerId !== e.pointerId) return;
    try {
      if (tinButton.hasPointerCapture(e.pointerId)) {
        tinButton.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    const elapsed = performance.now() - dragStartTime;
    const wasQuickTap = maxDragTravel < 7 && elapsed < 320;

    activePointerId = null;
    hoverFoodPoint = null;
    disableDragScrollLock();

    if (wasQuickTap) {
      tinVx = 0;
      tinVy = 0;
      setArmed(!isArmed);
    } else {
      tinVx = releaseVelX * 0.45;
      tinVy = releaseVelY * 0.45;
      if (isArmed) setArmed(false);
      isReturning = true;
      startLoop();
    }
  };

  // Keyboard activation on the tin button (`e.detail === 0`)
  const onTinClick = (e: MouseEvent) => {
    if (e.detail !== 0) return; // Pointer taps handled smoothly by pointerup
    const target = sampleSafePondPoint(bounds, 72);
    sprinklePinchAt(target.x, target.y, 4);
    keyboardPourUntil = performance.now() + 560;
    isReturning = true;
    announce('Sprinkled fish food into the pond.');
    startLoop();
  };

  const onTinKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && isArmed) {
      e.preventDefault();
      setArmed(false);
      announce('Put the food tin down.');
    }
  };

  // Pond water tap/click & keyboard handlers
  const onCanvasPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pondPointerId = e.pointerId;
    pondDownX = e.clientX;
    pondDownY = e.clientY;
  };

  const onCanvasPointerUp = (e: PointerEvent) => {
    if (pondPointerId !== e.pointerId) return;
    pondPointerId = null;
    if (Math.hypot(e.clientX - pondDownX, e.clientY - pondDownY) > 9) return; // Was scrolling

    const pt = clientToPond(e.clientX, e.clientY);
    if (!isPondOrNearPond(pt.x, pt.y, 6)) return;

    if (isArmed) {
      const dropX = clamp(pt.x, bounds.width * 0.20, bounds.width * 0.80);
      const dropY = clamp(pt.y, bounds.height * 0.26, bounds.height * 0.78);
      sprinklePinchAt(dropX, dropY, 4);
      announce('Sprinkled food onto the pond.');
      // Extend auto-dismiss nicely so visitor can sprinkle another pinch if desired
      if (armedAutoDismissTimer !== null) window.clearTimeout(armedAutoDismissTimer);
      armedAutoDismissTimer = window.setTimeout(() => setArmed(false), 4500);
    } else {
      spawnRipple(pt.x, pt.y, 34 + Math.random() * 12, 0.28, 2.0, 2);
      if (hasReducedMotion) {
        reducedMotionBurstUntil = performance.now() + 950;
      }
      startLoop();
    }
  };

  const onSceneKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (e.target !== scene) return;
    e.preventDefault();
    const pt = sampleSafePondPoint(bounds, 70);
    if (isArmed) {
      sprinklePinchAt(pt.x, pt.y, 4);
      announce('Sprinkled food onto the pond.');
    } else {
      spawnRipple(pt.x, pt.y, 38, 0.28, 2.0, 2);
      announce('Gentle ripple across the pond.');
      if (hasReducedMotion) reducedMotionBurstUntil = performance.now() + 950;
      startLoop();
    }
  };

  // Lifecycle observers
  const resizeObserver = new ResizeObserver(fitCanvas);
  resizeObserver.observe(scene);

  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      isVisible = entries.some((entry) => entry.isIntersecting);
      if (isVisible) startLoop();
      else stopLoop();
    },
    { rootMargin: '60px' }
  );
  intersectionObserver.observe(garden);

  const onVisibilityChange = () => {
    isTabVisible = !document.hidden;
    if (isTabVisible && isVisible) startLoop();
    else stopLoop();
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const onMotionChange = (ev: MediaQueryListEvent) => {
    hasReducedMotion = ev.matches;
    if (hasReducedMotion) {
      stopLoop();
      renderFrame(elapsedTime);
    } else {
      startLoop();
    }
  };
  motionQuery?.addEventListener('change', onMotionChange);

  tinButton.addEventListener('pointerdown', onTinPointerDown);
  tinButton.addEventListener('pointermove', onTinPointerMove);
  tinButton.addEventListener('pointerup', finishTinDrag);
  tinButton.addEventListener('pointercancel', finishTinDrag);
  tinButton.addEventListener('click', onTinClick);
  tinButton.addEventListener('keydown', onTinKeyDown);
  canvas.addEventListener('pointerdown', onCanvasPointerDown);
  canvas.addEventListener('pointerup', onCanvasPointerUp);
  scene.addEventListener('keydown', onSceneKeyDown);

  fitCanvas();

  // Lazy-load transparent watercolor sprite assets
  Promise.all([
    loadImage('/images/pond/water-wash.webp').then((img) => {
      if (!destroyed) waterWashImg = img;
    }),
    ...fishList.map((f) =>
      loadImage(f.spec.src).then((img) => {
        if (destroyed) return;
        f.img = img;
        f.shadow = buildKoiShadow(img);
      })
    ),
  ])
    .then(() => {
      if (destroyed) return;
      renderFrame(elapsedTime);
      startLoop();
    })
    .catch(() => {
      // Static pond-base illustration stays graceful if an asset fails offline
    });

  return {
    destroy: () => {
      destroyed = true;
      stopLoop();
      disableDragScrollLock();
      if (armedAutoDismissTimer !== null) {
        window.clearTimeout(armedAutoDismissTimer);
        armedAutoDismissTimer = null;
      }
      if (reducedClearTimer !== null) {
        window.clearTimeout(reducedClearTimer);
        reducedClearTimer = null;
      }
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      motionQuery?.removeEventListener('change', onMotionChange);
      tinButton.removeEventListener('pointerdown', onTinPointerDown);
      tinButton.removeEventListener('pointermove', onTinPointerMove);
      tinButton.removeEventListener('pointerup', finishTinDrag);
      tinButton.removeEventListener('pointercancel', finishTinDrag);
      tinButton.removeEventListener('click', onTinClick);
      tinButton.removeEventListener('keydown', onTinKeyDown);
      canvas.removeEventListener('pointerdown', onCanvasPointerDown);
      canvas.removeEventListener('pointerup', onCanvasPointerUp);
      scene.removeEventListener('keydown', onSceneKeyDown);
    },
  };
}
