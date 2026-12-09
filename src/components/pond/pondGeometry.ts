/**
 * Normalized [0..1] shoreline polygon matching `public/images/pond/pond-base.webp` (1120x630).
 * Points trace clockwise around the inner water edge, inset cleanly inside rocks and soil.
 */
export const POND_LOGICAL_WIDTH = 1120;
export const POND_LOGICAL_HEIGHT = 630;

export const WATER_SHORELINE_NORM: ReadonlyArray<readonly [number, number]> = [
  [0.822, 0.500],
  [0.810, 0.560],
  [0.782, 0.612],
  [0.732, 0.638],
  [0.682, 0.680],
  [0.635, 0.692],
  [0.585, 0.725],
  [0.534, 0.764],
  [0.480, 0.800],
  [0.420, 0.808],
  [0.362, 0.794],
  [0.314, 0.758],
  [0.286, 0.710],
  [0.238, 0.662],
  [0.196, 0.616],
  [0.183, 0.554],
  [0.188, 0.480],
  [0.217, 0.424],
  [0.248, 0.380],
  [0.296, 0.356],
  [0.322, 0.312],
  [0.376, 0.318],
  [0.432, 0.328],
  [0.492, 0.284],
  [0.554, 0.241],
  [0.608, 0.232],
  [0.654, 0.246],
  [0.694, 0.280],
  [0.720, 0.338],
  [0.776, 0.364],
  [0.806, 0.414],
  [0.821, 0.458],
];

export interface Vec2 {
  x: number;
  y: number;
}

export interface PondBounds {
  width: number;
  height: number;
  center: Vec2;
  polygon: Vec2[];
}

export function createPondBounds(
  width: number = POND_LOGICAL_WIDTH,
  height: number = POND_LOGICAL_HEIGHT
): PondBounds {
  const polygon = WATER_SHORELINE_NORM.map(([nx, ny]) => ({
    x: nx * width,
    y: ny * height,
  }));
  return {
    width,
    height,
    center: { x: 0.5 * width, y: 0.525 * height },
    polygon,
  };
}

/** Ray-casting point-in-polygon check against the pond shoreline. */
export function isPointInPolygon(x: number, y: number, poly: readonly Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;

    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Signed distance to the pond shoreline: positive inside water, negative outside.
 * Writes the inward unit normal into `outNormal` to avoid per-frame allocations.
 */
export function signedShorelineDistance(
  x: number,
  y: number,
  bounds: PondBounds,
  outNormal: Vec2
): number {
  const poly = bounds.polygon;
  let minDistSq = Infinity;
  let nearestX = bounds.center.x;
  let nearestY = bounds.center.y;

  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const ax = poly[j].x;
    const ay = poly[j].y;
    const bx = poly[i].x;
    const by = poly[i].y;

    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((x - ax) * abx + (y - ay) * aby) / lenSq)) : 0;
    const px = ax + abx * t;
    const py = ay + aby * t;
    const dx = x - px;
    const dy = y - py;
    const dSq = dx * dx + dy * dy;

    if (dSq < minDistSq) {
      minDistSq = dSq;
      nearestX = px;
      nearestY = py;
    }
  }

  const dist = Math.sqrt(minDistSq);
  const inside = isPointInPolygon(x, y, poly);

  if (dist > 1e-4) {
    const sign = inside ? 1 : -1;
    outNormal.x = ((x - nearestX) / dist) * sign;
    outNormal.y = ((y - nearestY) / dist) * sign;
  } else {
    const cx = bounds.center.x - x;
    const cy = bounds.center.y - y;
    const cl = Math.hypot(cx, cy) || 1;
    outNormal.x = cx / cl;
    outNormal.y = cy / cl;
  }

  return inside ? dist : -dist;
}

/** Traces a smooth closed curve along the pond shoreline for Canvas clipping. */
export function traceSmoothPondPath(ctx: CanvasRenderingContext2D, poly: readonly Vec2[]): void {
  const n = poly.length;
  if (n < 3) return;
  const firstMidX = (poly[n - 1].x + poly[0].x) * 0.5;
  const firstMidY = (poly[n - 1].y + poly[0].y) * 0.5;
  ctx.beginPath();
  ctx.moveTo(firstMidX, firstMidY);
  for (let i = 0; i < n; i++) {
    const next = poly[(i + 1) % n];
    const midX = (poly[i].x + next.x) * 0.5;
    const midY = (poly[i].y + next.y) * 0.5;
    ctx.quadraticCurveTo(poly[i].x, poly[i].y, midX, midY);
  }
  ctx.closePath();
}

/** Picks a natural interior point inside the pond polygon with safe margin from stones. */
export function sampleSafePondPoint(bounds: PondBounds, margin = 58): Vec2 {
  const normal = { x: 0, y: 0 };
  for (let attempt = 0; attempt < 24; attempt++) {
    const x = bounds.width * (0.24 + Math.random() * 0.52);
    const y = bounds.height * (0.30 + Math.random() * 0.44);
    if (signedShorelineDistance(x, y, bounds, normal) >= margin) {
      return { x, y };
    }
  }
  return { x: bounds.center.x, y: bounds.center.y };
}
