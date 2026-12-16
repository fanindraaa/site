interface Point {
  x: number;
  y: number;
}

interface LineBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const EXCLUDED_ANCESTOR_SELECTOR =
  'figcaption, .not-prose, h1, h2, h3, h4, h5, h6, pre, code, [data-highlight-ignore]';
const HOST_BLOCK_SELECTOR = 'p, li, blockquote, dd, dt, td, th, section, .editorial-prose';

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function createRng(seed: number): () => number {
  let state = seed || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function selectTrimmedContents(el: HTMLElement): Range {
  const range = document.createRange();
  range.selectNodeContents(el);

  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    if (current instanceof Text && current.data.length > 0) {
      textNodes.push(current);
    }
    current = walker.nextNode();
  }

  const firstNonEmpty = textNodes.find((n) => /\S/.test(n.data));
  const lastNonEmpty = [...textNodes].reverse().find((n) => /\S/.test(n.data));

  if (firstNonEmpty && lastNonEmpty) {
    const startOffset = firstNonEmpty.data.search(/\S/);
    const trailingMatch = lastNonEmpty.data.match(/\s*$/);
    const endOffset = lastNonEmpty.data.length - (trailingMatch ? trailingMatch[0].length : 0);
    if (startOffset >= 0 && endOffset >= 0) {
      range.setStart(firstNonEmpty, startOffset);
      range.setEnd(lastNonEmpty, endOffset);
    }
  }

  return range;
}

function mergeLineRects(rawRects: DOMRect[]): LineBox[] {
  const valid = rawRects
    .filter((r) => r.width >= 1.5 && r.height >= 2)
    .map((r) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom }));

  if (valid.length === 0) return [];

  valid.sort((a, b) => {
    const midA = (a.top + a.bottom) * 0.5;
    const midB = (b.top + b.bottom) * 0.5;
    const minH = Math.min(a.bottom - a.top, b.bottom - b.top);
    if (Math.abs(midA - midB) > minH * 0.45) {
      return midA - midB;
    }
    return a.left - b.left;
  });

  const merged: LineBox[] = [];
  for (const rect of valid) {
    const height = rect.bottom - rect.top;
    const midY = (rect.top + rect.bottom) * 0.5;
    const prev = merged[merged.length - 1];
    if (prev) {
      const prevHeight = prev.bottom - prev.top;
      const prevMidY = (prev.top + prev.bottom) * 0.5;
      if (Math.abs(midY - prevMidY) <= Math.min(height, prevHeight) * 0.48) {
        prev.left = Math.min(prev.left, rect.left);
        prev.right = Math.max(prev.right, rect.right);
        prev.top = Math.min(prev.top, rect.top);
        prev.bottom = Math.max(prev.bottom, rect.bottom);
        continue;
      }
    }
    merged.push({ ...rect });
  }

  return merged;
}

function toSmoothClosedPath(points: Point[]): string {
  if (points.length < 3) return '';
  const f = (n: number) => n.toFixed(2);
  const last = points[points.length - 1];
  const first = points[0];
  let d = `M ${f((last.x + first.x) * 0.5)} ${f((last.y + first.y) * 0.5)}`;

  for (let i = 0; i < points.length; i += 1) {
    const curr = points[i];
    const next = points[(i + 1) % points.length];
    const midX = (curr.x + next.x) * 0.5;
    const midY = (curr.y + next.y) * 0.5;
    d += ` Q ${f(curr.x)} ${f(curr.y)}, ${f(midX)} ${f(midY)}`;
  }

  return `${d} Z`;
}

function buildStrokePath(
  x0: number,
  y0: number,
  width: number,
  height: number,
  seed: number,
  jitterScale = 1
): string {
  const rand = createRng(seed);
  const slant = clamp(height * 0.21, 2.6, 4.4);
  const leftTilt = (rand() - 0.5) * 1.8 * jitterScale;
  const rightTilt = (rand() - 0.5) * 1.8 * jitterScale;
  const bow = (rand() - 0.5) * 1.6 * jitterScale;

  const topStartX = x0 + slant * 0.58;
  const topEndX = x0 + width + slant * 0.42;
  const bottomStartX = x0 - slant * 0.42;
  const bottomEndX = x0 + width - slant * 0.58;

  const topStartY = y0 + leftTilt;
  const topEndY = y0 + rightTilt;
  const bottomStartY = y0 + height + leftTilt * 0.65;
  const bottomEndY = y0 + height + rightTilt * 0.65;

  const steps = clamp(Math.round(width / 26), 3, 14);
  const cornerInsetX = Math.min(3.5, width * 0.14);
  const cornerInsetY = Math.min(2.6, height * 0.22);

  const pts: Point[] = [];

  // Top-left chisel shoulder -> top edge -> top-right chisel shoulder
  pts.push({ x: topStartX, y: topStartY });
  pts.push({ x: topStartX + cornerInsetX, y: topStartY + (rand() - 0.5) * 0.9 * jitterScale });

  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const x = topStartX + (topEndX - topStartX) * t;
    const baseY = topStartY + (topEndY - topStartY) * t + Math.sin(t * Math.PI) * bow;
    const wobble = (rand() - 0.5) * 2.4 * jitterScale;
    pts.push({ x, y: baseY + wobble });
  }

  pts.push({ x: topEndX - cornerInsetX, y: topEndY + (rand() - 0.5) * 0.9 * jitterScale });
  pts.push({ x: topEndX, y: topEndY });

  // Right chisel edge down
  pts.push({
    x: topEndX - slant * 0.16 + (rand() - 0.5) * 0.7,
    y: topEndY + cornerInsetY,
  });
  pts.push({
    x: bottomEndX + slant * 0.16 + (rand() - 0.5) * 0.7,
    y: bottomEndY - cornerInsetY,
  });

  // Bottom-right chisel shoulder -> bottom edge -> bottom-left chisel shoulder
  pts.push({ x: bottomEndX, y: bottomEndY });
  pts.push({ x: bottomEndX - cornerInsetX, y: bottomEndY + (rand() - 0.5) * 0.9 * jitterScale });

  for (let i = steps - 1; i >= 1; i -= 1) {
    const t = i / steps;
    const x = bottomStartX + (bottomEndX - bottomStartX) * t;
    const baseY = bottomStartY + (bottomEndY - bottomStartY) * t + Math.sin(t * Math.PI) * bow * 0.75;
    const wobble = (rand() - 0.5) * 2.6 * jitterScale;
    pts.push({ x, y: baseY + wobble });
  }

  pts.push({ x: bottomStartX + cornerInsetX, y: bottomStartY + (rand() - 0.5) * 0.9 * jitterScale });
  pts.push({ x: bottomStartX, y: bottomStartY });

  // Left chisel edge up
  pts.push({
    x: bottomStartX + slant * 0.16 + (rand() - 0.5) * 0.7,
    y: bottomStartY - cornerInsetY,
  });
  pts.push({
    x: topStartX - slant * 0.16 + (rand() - 0.5) * 0.7,
    y: topStartY + cornerInsetY,
  });

  return toSmoothClosedPath(pts);
}

function createLineSvg(
  relLeft: number,
  relTop: number,
  lineWidth: number,
  lineHeight: number,
  seed: number,
  visibleImmediately: boolean
): SVGSVGElement {
  const strokeTopOffset = lineHeight * 0.04;
  const strokeBottomOffset = lineHeight * 0.12;
  const strokeHeight = Math.max(10, lineHeight - strokeTopOffset - strokeBottomOffset);

  const bleedLeft = 5;
  const bleedRight = 5;
  const strokeWidth = lineWidth + bleedLeft + bleedRight;

  const padX = 5;
  const padY = 5;
  const svgWidth = strokeWidth + padX * 2;
  const svgHeight = strokeHeight + padY * 2;

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'case-hl-stroke');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', `0 0 ${svgWidth.toFixed(1)} ${svgHeight.toFixed(1)}`);
  svg.setAttribute('width', svgWidth.toFixed(1));
  svg.setAttribute('height', svgHeight.toFixed(1));
  svg.style.left = `${(relLeft - bleedLeft - padX).toFixed(2)}px`;
  svg.style.top = `${(relTop + strokeTopOffset - padY).toFixed(2)}px`;

  if (visibleImmediately) {
    svg.dataset.hlVisible = 'true';
  }

  const mainPath = document.createElementNS(SVG_NS, 'path');
  mainPath.setAttribute('d', buildStrokePath(padX, padY, strokeWidth, strokeHeight, seed, 1));
  mainPath.setAttribute('fill', 'var(--highlight)');
  svg.appendChild(mainPath);

  const inkInsetX = Math.min(1.8, strokeWidth * 0.05);
  const inkInsetY = Math.min(0.8, strokeHeight * 0.06);
  if (strokeWidth - inkInsetX * 2 > 8 && strokeHeight - inkInsetY * 2 > 6) {
    const edgePath = document.createElementNS(SVG_NS, 'path');
    edgePath.setAttribute(
      'd',
      buildStrokePath(
        padX + inkInsetX,
        padY + inkInsetY,
        strokeWidth - inkInsetX * 2,
        strokeHeight - inkInsetY * 2,
        seed + 101,
        1.15
      )
    );
    edgePath.setAttribute('fill', 'var(--highlight-edge)');
    svg.appendChild(edgePath);
  }

  return svg;
}

export function initCaseStudyHighlights(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  const proseRoots = Array.from(document.querySelectorAll<HTMLElement>('.editorial-prose'));
  if (proseRoots.length === 0) return () => {};

  const targets: HTMLElement[] = [];
  for (const root of proseRoots) {
    const candidates = root.querySelectorAll<HTMLElement>('strong, b');
    candidates.forEach((el) => {
      if (el.closest(EXCLUDED_ANCESTOR_SELECTOR)) return;
      if (!el.textContent?.trim()) return;
      targets.push(el);
    });
  }

  if (targets.length === 0) return () => {};

  const reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const revealed = new WeakSet<HTMLElement>();
  const targetSvgs = new Map<HTMLElement, SVGSVGElement[]>();
  const hostLayers = new Map<HTMLElement, HTMLElement>();
  const hostSnapshot = new Map<HTMLElement, string>();

  let isInitialBatch = true;
  let observer: IntersectionObserver | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let rafLayoutId = 0;
  let destroyed = false;

  const ensureHostLayer = (host: HTMLElement): HTMLElement => {
    const existing = hostLayers.get(host);
    if (existing && existing.isConnected) return existing;

    host.classList.add('case-hl-host');
    const layer = document.createElement('span');
    layer.className = 'case-hl-layer';
    layer.setAttribute('aria-hidden', 'true');
    host.appendChild(layer);
    hostLayers.set(host, layer);
    return layer;
  };

  const revealTargets = (els: HTMLElement[]) => {
    const sorted = [...els].sort(
      (a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top
    );

    const leadOffset = isInitialBatch ? 140 : 40;
    isInitialBatch = false;

    const toActivate: SVGSVGElement[] = [];

    sorted.forEach((el, idx) => {
      if (revealed.has(el)) return;
      revealed.add(el);
      observer?.unobserve(el);

      const svgs = targetSvgs.get(el);
      if (!svgs || svgs.length === 0) return;

      const batchStagger = Math.min(idx * 85, 255);
      let cursorDelay = leadOffset + batchStagger;

      svgs.forEach((svg) => {
        const width = Number.parseFloat(svg.getAttribute('width') || '120');
        const duration = clamp(Math.round(280 + width * 0.55), 340, 560);
        svg.style.setProperty('--hl-duration', `${duration}ms`);
        svg.style.setProperty('--hl-delay', `${cursorDelay}ms`);
        cursorDelay += Math.round(duration * 0.72);
        toActivate.push(svg);
      });
    });

    if (toActivate.length === 0) return;

    // Double rAF ensures the browser paints clip-path: inset(0 100% 0 0) before transitioning.
    window.requestAnimationFrame(() => {
      if (destroyed) return;
      window.requestAnimationFrame(() => {
        if (destroyed) return;
        toActivate.forEach((svg) => {
          if (svg.isConnected) {
            svg.dataset.hlVisible = 'true';
          }
        });
      });
    });
  };

  const byHost = new Map<HTMLElement, HTMLElement[]>();
  targets.forEach((el, index) => {
    const host = el.closest<HTMLElement>(HOST_BLOCK_SELECTOR);
    if (!host) return;
    el.dataset.hlIndex = String(index);
    const list = byHost.get(host) ?? [];
    list.push(el);
    byHost.set(host, list);
  });

  const buildHighlights = () => {
    if (destroyed) return;
    const reduceMotion = reduceMotionQuery.matches;

    // Read every line before inserting SVGs to avoid a layout pass for each highlight.
    const updates: Array<() => void> = [];
    byHost.forEach((hostTargets, host) => {
      const hostRect = host.getBoundingClientRect();
      if (hostRect.width <= 0 || hostRect.height <= 0) return;

      const hostStyle = window.getComputedStyle(host);
      const borderLeft = Number.parseFloat(hostStyle.borderLeftWidth) || 0;
      const borderTop = Number.parseFloat(hostStyle.borderTopWidth) || 0;

      const measurements: Array<{
        el: HTMLElement;
        lines: LineBox[];
        key: string;
      }> = [];

      const snapshotParts: string[] = [];

      for (const el of hostTargets) {
        const range = selectTrimmedContents(el);
        const lines = mergeLineRects(Array.from(range.getClientRects()));
        const key = `${el.dataset.hlIndex || '0'}:${el.textContent?.trim() || ''}`;
        measurements.push({ el, lines, key });

        for (const l of lines) {
          snapshotParts.push(
            `${(l.left - hostRect.left).toFixed(1)},${(l.top - hostRect.top).toFixed(1)},${(
              l.right - l.left
            ).toFixed(1)},${(l.bottom - l.top).toFixed(1)}`
          );
        }
      }

      const nextSnapshot = snapshotParts.join('|');
      if (hostSnapshot.get(host) === nextSnapshot) return;
      hostSnapshot.set(host, nextSnapshot);

      const { scrollLeft, scrollTop } = host;
      updates.push(() => {
        const layer = ensureHostLayer(host);
        layer.replaceChildren();

        for (const { el, lines, key } of measurements) {
          const alreadyVisible = reduceMotion || revealed.has(el);
          const svgs: SVGSVGElement[] = [];

          lines.forEach((line, lineIdx) => {
            const relLeft = line.left - hostRect.left - borderLeft + scrollLeft;
            const relTop = line.top - hostRect.top - borderTop + scrollTop;
            const lineWidth = line.right - line.left;
            const lineHeight = line.bottom - line.top;
            const seed = hashString(`${key}:${lineIdx}`);

            const svg = createLineSvg(
              relLeft,
              relTop,
              lineWidth,
              lineHeight,
              seed,
              alreadyVisible
            );
            layer.appendChild(svg);
            svgs.push(svg);
          });

          targetSvgs.set(el, svgs);
        }
      });
    });
    updates.forEach(update => update());
  };

  buildHighlights();

  if (reduceMotionQuery.matches) {
    targets.forEach((el) => revealed.add(el));
  } else if (typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver(
      (entries) => {
        const entering = entries
          .filter((entry) => entry.isIntersecting)
          .map((entry) => entry.target as HTMLElement);
        if (entering.length > 0) {
          revealTargets(entering);
        }
      },
      { rootMargin: '0px', threshold: 0.2 }
    );

    targets.forEach((el) => {
      const rect = el.getBoundingClientRect();
      // If user landed mid-page via anchor link, already-scrolled-above highlights should be ready.
      if (rect.bottom < 0) {
        revealed.add(el);
        targetSvgs.get(el)?.forEach((svg) => {
          svg.dataset.hlVisible = 'true';
        });
      } else {
        observer?.observe(el);
      }
    });
  } else {
    targets.forEach((el) => {
      revealed.add(el);
      targetSvgs.get(el)?.forEach((svg) => {
        svg.dataset.hlVisible = 'true';
      });
    });
  }

  const scheduleRebuild = () => {
    if (destroyed) return;
    if (rafLayoutId) window.cancelAnimationFrame(rafLayoutId);
    rafLayoutId = window.requestAnimationFrame(() => {
      rafLayoutId = 0;
      buildHighlights();
    });
  };

  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(scheduleRebuild);
    proseRoots.forEach((root) => resizeObserver?.observe(root));
  } else {
    window.addEventListener('resize', scheduleRebuild, { passive: true });
  }

  if (document.fonts && typeof document.fonts.ready?.then === 'function') {
    document.fonts.ready.then(() => {
      scheduleRebuild();
    });
  }

  return () => {
    destroyed = true;
    if (rafLayoutId) window.cancelAnimationFrame(rafLayoutId);
    observer?.disconnect();
    resizeObserver?.disconnect();
    window.removeEventListener('resize', scheduleRebuild);
    hostLayers.forEach((layer) => layer.remove());
    hostLayers.clear();
    hostSnapshot.clear();
    targetSvgs.clear();
  };
}
