import React, { useCallback, useEffect, useRef, useState } from 'react';

interface FigmaFrameTextProps {
  children: React.ReactNode;
  /** When provided, the text becomes a link and gains a trailing arrow affordance. */
  href?: string;
  /** Accessible name for the link. Defaults to the visible text. */
  ariaLabel?: string;
}

interface BoxDimensions {
  width: number;
  height: number;
}

export const FigmaFrameText: React.FC<FigmaFrameTextProps> = ({
  children,
  href,
  ariaLabel,
}) => {
  const rootRef = useRef<HTMLElement | null>(null);
  const textRef = useRef<HTMLSpanElement | null>(null);
  const [active, setActive] = useState(false);
  const [dims, setDims] = useState<BoxDimensions | null>(null);
  const isLink = Boolean(href);

  // Native focus listeners keep the selection frame visible for keyboard users.
  // React's delegated focus events don't fire reliably inside the Astro island.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    const handleFocusIn = () => setActive(true);
    const handleFocusOut = (event: FocusEvent) => {
      if (!el.contains(event.relatedTarget as Node | null)) {
        setActive(false);
      }
    };

    el.addEventListener('focusin', handleFocusIn);
    el.addEventListener('focusout', handleFocusOut);

    return () => {
      el.removeEventListener('focusin', handleFocusIn);
      el.removeEventListener('focusout', handleFocusOut);
    };
  }, [isLink]);

  const setRootRef = useCallback((node: HTMLElement | null) => {
    rootRef.current = node;
  }, []);

  useEffect(() => {
    const el = textRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      const width = Math.round(rect.width);
      const height = Math.round(rect.height);
      setDims((prev) =>
        prev && prev.width === width && prev.height === height
          ? prev
          : { width, height }
      );
    };

    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(el);

    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) measure();
    });

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, []);

  const handlePointerEnter = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse') {
      setActive(true);
    }
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse') {
      setActive(false);
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLElement>) => {
    // Only toggle on touch/pen taps; mouse interaction is handled by hover/focus.
    const pointerEvent = e.nativeEvent;
    if (
      typeof PointerEvent !== 'undefined' &&
      pointerEvent instanceof PointerEvent &&
      pointerEvent.pointerType !== 'mouse'
    ) {
      setActive((prev) => !prev);
    }
  };

  const rootClassName = `relative inline-block whitespace-nowrap align-baseline select-none outline-none ${
    isLink ? 'cursor-pointer' : 'cursor-default'
  } ${active ? 'z-20' : 'z-10'}`;

  const content = (
    <>
      <span
        ref={textRef}
        className="relative z-10 inline-block text-[var(--text-emphasis)] font-semibold"
      >
        {children}
      </span>

      {/* Quiet resting affordance that fades cleanly when the selection frame appears */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 right-0 bottom-[0.06em] border-b border-dashed border-[var(--border-guide)]"
        style={{
          opacity: active ? 0 : 1,
          transition: 'opacity var(--duration-brief) var(--ease-out)',
        }}
      />

      {/* Figma-style selection bounding box + corner handles + dimensions pill */}
      <span
        aria-hidden="true"
        className={`absolute top-[-1px] bottom-[-1px] left-[-6px] border-[1.5px] border-[var(--accent)] ${
          isLink ? 'right-[-28px]' : 'right-[-6px]'
        }`}
        style={{
          opacity: active ? 1 : 0,
          pointerEvents: isLink && active ? 'auto' : 'none',
          transform: active ? 'scale(1)' : 'scale(0.96)',
          transition: active
            ? 'opacity var(--duration-control) var(--ease-out), transform var(--duration-control) var(--ease-out)'
            : 'opacity var(--duration-brief) var(--ease-out), transform var(--duration-brief) var(--ease-out)',
        }}
      >
        <span className="absolute -top-[4px] -left-[4px] w-[7px] h-[7px] bg-[var(--bg-surface)] border-[1.5px] border-[var(--accent)] rounded-[var(--radius-handle)]" />
        <span className="absolute -top-[4px] -right-[4px] w-[7px] h-[7px] bg-[var(--bg-surface)] border-[1.5px] border-[var(--accent)] rounded-[var(--radius-handle)]" />
        <span className="absolute -bottom-[4px] -left-[4px] w-[7px] h-[7px] bg-[var(--bg-surface)] border-[1.5px] border-[var(--accent)] rounded-[var(--radius-handle)]" />
        <span className="absolute -bottom-[4px] -right-[4px] w-[7px] h-[7px] bg-[var(--bg-surface)] border-[1.5px] border-[var(--accent)] rounded-[var(--radius-handle)]" />

        {isLink ? (
          <span
            className="absolute right-[3px] top-1/2 flex items-center justify-center w-[18px] h-[18px] rounded-full bg-[var(--accent)] text-[var(--text-inverse)] shadow-[var(--shadow-frame)]"
            style={{
              opacity: active ? 1 : 0,
              transform: active
                ? 'translateY(-50%) scale(1)'
                : 'translateY(-50%) scale(0.6)',
              transition: active
                ? 'opacity var(--duration-cursor) var(--ease-out), transform var(--duration-motion) var(--ease-out)'
                : 'opacity var(--duration-short) var(--ease-out), transform var(--duration-short) var(--ease-out)',
            }}
          >
            <svg
              width="11"
              height="11"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M3.5 8h9M8.5 4l4 4-4 4"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        ) : (
          dims && (
            <span className="absolute left-1/2 top-[calc(100%+3px)] -translate-x-1/2 px-1.5 py-[3px] rounded-sm bg-[var(--accent)] text-[var(--text-inverse)] text-micro leading-none font-medium tracking-normal tabular-nums whitespace-nowrap shadow-[var(--shadow-measure)]">
              {dims.width} &times; {dims.height}
            </span>
          )
        )}
      </span>
    </>
  );

  if (isLink) {
    return (
      <a
        ref={setRootRef}
        href={href}
        aria-label={ariaLabel}
        className={rootClassName}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        onClick={handleClick}
      >
        {content}
      </a>
    );
  }

  return (
    <span
      ref={setRootRef}
      className={rootClassName}
      tabIndex={0}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onClick={handleClick}
    >
      {content}
    </span>
  );
};
