import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SilkyRibbon } from './SilkyRibbon';

export type CursorIconName =
  | 'book'
  | 'play'
  | 'code'
  | 'sparkles'
  | 'pen'
  | 'cpu'
  | 'film'
  | 'compass'
  | 'map-pin'
  | 'arrow-up-right'
  | 'eye';

const SAFE_SVG_TAGS = new Set([
  'svg',
  'g',
  'path',
  'circle',
  'ellipse',
  'rect',
  'line',
  'polyline',
  'polygon',
]);

const SAFE_SVG_ATTRS = new Set([
  'viewbox',
  'fill',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'd',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'width',
  'height',
  'points',
  'transform',
  'opacity',
  'fill-rule',
  'clip-rule',
]);

function sanitizeInlineSvg(rawSvg: string): string | null {
  if (typeof window === 'undefined' || !rawSvg.trim().startsWith('<svg')) {
    return null;
  }

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawSvg, 'image/svg+xml');
    const root = doc.documentElement;
    if (!root || root.tagName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) {
      return null;
    }

    const cleanNode = (node: Element): Element | null => {
      const tag = node.tagName.toLowerCase();
      if (!SAFE_SVG_TAGS.has(tag)) return null;

      const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const attr of Array.from(node.attributes)) {
        const name = attr.name.toLowerCase();
        if (SAFE_SVG_ATTRS.has(name)) {
          el.setAttribute(attr.name, attr.value);
        }
      }

      if (tag === 'svg') {
        el.setAttribute('width', '13');
        el.setAttribute('height', '13');
        el.setAttribute('aria-hidden', 'true');
        if (!el.getAttribute('viewBox')) {
          el.setAttribute('viewBox', '0 0 24 24');
        }
      }

      for (const child of Array.from(node.children)) {
        const cleanedChild = cleanNode(child);
        if (cleanedChild) el.appendChild(cleanedChild);
      }

      return el;
    };

    const sanitized = cleanNode(root);
    return sanitized ? sanitized.outerHTML : null;
  } catch {
    return null;
  }
}

const BuiltInIcon: React.FC<{ name: string }> = ({ name }) => {
  const commonProps = {
    width: 13,
    height: 13,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    className: 'shrink-0',
  };

  switch (name) {
    case 'book':
      return (
        <svg {...commonProps}>
          <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
          <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
        </svg>
      );
    case 'play':
      return (
        <svg {...commonProps}>
          <polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'code':
      return (
        <svg {...commonProps}>
          <polyline points="16 18 22 12 16 6" />
          <polyline points="8 6 2 12 8 18" />
        </svg>
      );
    case 'sparkles':
      return (
        <svg {...commonProps}>
          <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
          <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z" />
        </svg>
      );
    case 'pen':
      return (
        <svg {...commonProps}>
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
        </svg>
      );
    case 'cpu':
      return (
        <svg {...commonProps}>
          <rect x="6" y="6" width="12" height="12" rx="2" />
          <rect x="9" y="9" width="6" height="6" />
          <path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" />
        </svg>
      );
    case 'film':
      return (
        <svg {...commonProps}>
          <rect x="2" y="4" width="20" height="16" rx="2" />
          <path d="M7 4v16M17 4v16M2 9h5M2 15h5M17 9h5M17 15h5" />
        </svg>
      );
    case 'compass':
      return (
        <svg {...commonProps}>
          <circle cx="12" cy="12" r="9" />
          <polygon points="16.2 7.8 14.1 14.1 7.8 16.2 9.9 9.9 16.2 7.8" />
        </svg>
      );
    case 'map-pin':
      return (
        <svg {...commonProps}>
          <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
          <circle cx="12" cy="10" r="3" />
        </svg>
      );
    case 'eye':
      return (
        <svg {...commonProps}>
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
    case 'arrow-up-right':
      return (
        <svg {...commonProps}>
          <path d="M7 17L17 7" />
          <path d="M7 7h10v10" />
        </svg>
      );
    default:
      return null;
  }
};

interface CursorState {
  text: string;
  icon: string;
  svg: string;
  visible: boolean;
}

export const CustomCursor: React.FC = () => {
  const [enabled, setEnabled] = useState(false);
  const [cursorState, setCursorState] = useState<CursorState>({
    text: '',
    icon: '',
    svg: '',
    visible: false,
  });
  const [typedText, setTypedText] = useState('');

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const labelRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef({ x: -200, y: -200 });
  const currentRef = useRef({ x: -200, y: -200 });
  const hasPositionedRef = useRef(false);
  const visibleRef = useRef(false);
  const lastTargetRef = useRef<HTMLElement | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      return;
    }
    setEnabled(true);

    const startRaf = () => {
      if (rafRef.current !== null) return;
      const tick = () => {
        const wrapper = wrapperRef.current;
        const targetX = pointerRef.current.x;
        const targetY = pointerRef.current.y;

        if (!hasPositionedRef.current) {
          currentRef.current.x = targetX;
          currentRef.current.y = targetY;
          hasPositionedRef.current = true;
        } else {
          currentRef.current.x += (targetX - currentRef.current.x) * 0.24;
          currentRef.current.y += (targetY - currentRef.current.y) * 0.24;
        }

        if (wrapper) {
          const labelWidth = labelRef.current?.offsetWidth || 120;
          const labelHeight = labelRef.current?.offsetHeight || 20;
          const margin = 16;
          let drawX = currentRef.current.x + 14;
          let drawY = currentRef.current.y + 16;

          if (drawX + labelWidth + margin > window.innerWidth) {
            drawX = currentRef.current.x - labelWidth - 14;
          }
          if (drawY + labelHeight + margin > window.innerHeight) {
            drawY = currentRef.current.y - labelHeight - 14;
          }

          wrapper.style.transform = `translate3d(${drawX}px, ${drawY}px, 0)`;
        }

        const dx = Math.abs(targetX - currentRef.current.x);
        const dy = Math.abs(targetY - currentRef.current.y);
        if (visibleRef.current || dx > 0.25 || dy > 0.25) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
        }
      };

      rafRef.current = requestAnimationFrame(tick);
    };

    const inspectTarget = (target: HTMLElement | null) => {
      const card = target?.closest('[data-cursor-text], [data-cursor-interactive]') as HTMLElement | null;
      const text = card?.getAttribute('data-cursor-text')?.trim() || '';
      const icon = card?.getAttribute('data-cursor-icon')?.trim() || '';
      const svg = card?.getAttribute('data-cursor-svg')?.trim() || '';

      if (text) {
        if (!visibleRef.current) {
          currentRef.current.x = pointerRef.current.x;
          currentRef.current.y = pointerRef.current.y;
          hasPositionedRef.current = true;
        }
        visibleRef.current = true;
        setCursorState((prev) => {
          if (prev.visible && prev.text === text && prev.icon === icon && prev.svg === svg) {
            return prev;
          }
          return { text, icon, svg, visible: true };
        });
        startRaf();
      } else if (visibleRef.current) {
        visibleRef.current = false;
        setCursorState((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      pointerRef.current.x = e.clientX;
      pointerRef.current.y = e.clientY;

      if (!hasPositionedRef.current) {
        currentRef.current.x = e.clientX;
        currentRef.current.y = e.clientY;
        hasPositionedRef.current = true;
      }

      const target = e.target as HTMLElement | null;
      if (target !== lastTargetRef.current) {
        lastTargetRef.current = target;
        inspectTarget(target);
      }

      if (visibleRef.current) {
        startRaf();
      }
    };

    const onScroll = () => {
      if (!visibleRef.current) return;
      const el = document.elementFromPoint(pointerRef.current.x, pointerRef.current.y) as HTMLElement | null;
      if (el !== lastTargetRef.current) {
        lastTargetRef.current = el;
        inspectTarget(el);
      }
    };

    const onMouseLeave = () => {
      visibleRef.current = false;
      hasPositionedRef.current = false;
      lastTargetRef.current = null;
      setCursorState((prev) => (prev.visible ? { ...prev, visible: false } : prev));
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    document.documentElement.addEventListener('mouseleave', onMouseLeave);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll);
      document.documentElement.removeEventListener('mouseleave', onMouseLeave);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Typewriter animation whenever active label changes
  useEffect(() => {
    if (!cursorState.visible || !cursorState.text) {
      return;
    }

    const fullText = cursorState.text;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setTypedText(fullText);
      return;
    }

    let index = 1;
    setTypedText(fullText.slice(0, 1));

    const interval = window.setInterval(() => {
      index += 1;
      if (index >= fullText.length) {
        setTypedText(fullText);
        window.clearInterval(interval);
      } else {
        setTypedText(fullText.slice(0, index));
      }
    }, 26);

    return () => window.clearInterval(interval);
  }, [cursorState.text, cursorState.visible]);

  const sanitizedCustomSvg = useMemo(() => {
    const raw = cursorState.svg || (cursorState.icon.startsWith('<svg') ? cursorState.icon : '');
    return raw ? sanitizeInlineSvg(raw) : null;
  }, [cursorState.svg, cursorState.icon]);

  const showIcon = Boolean(sanitizedCustomSvg || cursorState.icon);

  if (!enabled) return null;

  return (
    <>
      <SilkyRibbon
        length={30}
        width={4}
        smooth={0.1}
        alpha={1}
        color="255, 255, 255"
        blendMode="difference"
        fadeTail={true}
      />
      
      <div
        ref={wrapperRef}
        className="fixed top-0 left-0 pointer-events-none z-[100000] hidden md:block select-none"
        style={{
          transform: 'translate3d(-200px, -200px, 0)',
          mixBlendMode: 'difference',
        }}
        aria-hidden="true"
      >
        <div
          ref={labelRef}
          className="inline-flex items-center gap-1.5 text-[var(--text-inverse)]"
          style={{
            opacity: cursorState.visible ? 1 : 0,
            transform: cursorState.visible
              ? 'scale(1) translateY(0px)'
              : 'scale(0.95) translateY(3px)',
            transition:
              'opacity var(--duration-cursor) var(--ease-out), transform var(--duration-cursor) var(--ease-out)',
          }}
        >
          {showIcon && (
            <span className="inline-flex items-center justify-center shrink-0">
              {sanitizedCustomSvg ? (
                <span
                  className="inline-flex items-center justify-center"
                  dangerouslySetInnerHTML={{ __html: sanitizedCustomSvg }}
                />
              ) : (
                <BuiltInIcon name={cursorState.icon} />
              )}
            </span>
          )}

          <span className="font-[inherit] font-medium text-sm leading-none whitespace-nowrap">
            {typedText}
          </span>
        </div>
      </div>
    </>
  );
};
