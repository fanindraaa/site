import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface LightboxMedia {
  kind: 'image' | 'video';
  src: string;
  alt: string;
  caption?: string;
}

interface CaseStudyLightboxProps {
  selector?: string;
}

const DEFAULT_SELECTOR = '.editorial-prose img';

const CloseIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M6 6l12 12M18 6L6 18"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

const isLightboxTarget = (el: HTMLElement, selector: string) =>
  el.matches(selector) &&
  !el.closest('a') &&
  !el.closest('[data-lightbox-ignore]');

const getMediaLabel = (el: HTMLElement) =>
  el instanceof HTMLImageElement
    ? el.alt || ''
    : el.getAttribute('aria-label') || '';

const getMediaSrc = (el: HTMLElement) =>
  el instanceof HTMLImageElement
    ? el.currentSrc || el.src
    : (el as HTMLVideoElement).currentSrc || (el as HTMLVideoElement).src;

const CaseStudyLightbox: React.FC<CaseStudyLightboxProps> = ({
  selector = DEFAULT_SELECTOR,
}) => {
  const [media, setMedia] = useState<LightboxMedia | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setMedia(null), []);

  useEffect(() => {
    const items = document.querySelectorAll<HTMLElement>(selector);
    items.forEach((el) => {
      if (!isLightboxTarget(el, selector)) return;
      const isVideo = el instanceof HTMLVideoElement;
      const label = getMediaLabel(el);
      if (!el.hasAttribute('tabindex')) el.tabIndex = 0;
      if (!el.hasAttribute('role') || isVideo) el.setAttribute('role', 'button');
      if (!el.hasAttribute('aria-label') || isVideo) {
        const verb = isVideo ? 'Video' : 'View image';
        el.setAttribute('aria-label', label ? `${verb}: ${label}` : verb);
      }
    });

    const openMedia = (el: HTMLElement) => {
      if (!isLightboxTarget(el, selector)) return;
      const figure = el.closest('figure');
      const caption = figure?.querySelector('figcaption')?.textContent?.trim();
      const isVideo = el instanceof HTMLVideoElement;
      const alt = getMediaLabel(el);
      const src = getMediaSrc(el);
      if (!src) return;
      triggerRef.current = el;
      setMedia({
        kind: isVideo ? 'video' : 'image',
        src,
        alt,
        caption: caption || alt || undefined,
      });
    };

    const handleClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;

      const el = target.closest<HTMLElement>(selector);
      if (!el || !isLightboxTarget(el, selector)) return;
      if (el.closest('[data-did-drag="true"]')) return;

      event.preventDefault();
      openMedia(el);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;

      const target = event.target;
      if (!(target instanceof HTMLElement) || !isLightboxTarget(target, selector)) return;

      event.preventDefault();
      openMedia(target);
    };

    document.addEventListener('click', handleClick);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('click', handleClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [selector]);

  useEffect(() => {
    if (!media) return;

    const html = document.documentElement;
    const body = document.body;
    const previousHtmlOverflow = html.style.overflow;
    const previousBodyOverflow = body.style.overflow;

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    closeRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
        return;
      }

      if (event.key !== 'Tab' || !dialogRef.current) return;

      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
      if (!focusable.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      html.style.overflow = previousHtmlOverflow;
      body.style.overflow = previousBodyOverflow;
      triggerRef.current?.focus({ preventScroll: true });
    };
  }, [media, close]);

  if (!media || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="lightbox-backdrop fixed inset-0 z-[100000] flex items-center justify-center bg-[var(--overlay)] p-4 backdrop-blur-md sm:p-8"
      data-lenis-prevent
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={media.caption || (media.kind === 'video' ? 'Video preview' : 'Image preview')}
        className="pointer-events-none relative flex h-full w-full items-center justify-center"
      >
        <button
          ref={closeRef}
          type="button"
          onClick={close}
          aria-label={media.kind === 'video' ? 'Close video preview' : 'Close image preview'}
          className="pointer-events-auto absolute right-0 top-0 z-10 inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[var(--overlay-hover)] bg-[var(--overlay-control)] text-[var(--text-inverse)] backdrop-blur-md transition-[background-color,transform] duration-200 ease-[var(--ease-out)] hover:bg-[var(--overlay-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--text-inverse)]"
        >
          <CloseIcon />
        </button>

        <div className="lightbox-panel pointer-events-auto flex max-h-full w-full max-w-6xl flex-col items-center gap-4 sm:gap-5">
          {media.kind === 'video' ? (
            <video
              src={media.src}
              aria-label={media.alt}
              controls
              autoPlay
              loop
              muted
              playsInline
              className="max-h-[78vh] w-auto max-w-full object-contain shadow-[var(--shadow-lightbox)]"
            />
          ) : (
            <img
              src={media.src}
              alt={media.alt}
              draggable="false"
              className="max-h-[78vh] w-auto max-w-full object-contain shadow-[var(--shadow-lightbox)]"
            />
          )}

          {media.caption && (
            <p className="m-0 max-w-2xl text-center text-sm font-medium leading-snug text-[var(--overlay-caption)]">
              {media.caption}
            </p>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default CaseStudyLightbox;
