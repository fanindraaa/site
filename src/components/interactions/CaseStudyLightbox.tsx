import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface LightboxImage {
  src: string;
  alt: string;
  caption?: string;
}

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

const isLightboxImage = (img: HTMLImageElement) =>
  Boolean(img.closest('.editorial-prose')) &&
  !img.closest('a') &&
  !img.closest('[data-lightbox-ignore]');

const CaseStudyLightbox: React.FC = () => {
  const [image, setImage] = useState<LightboxImage | null>(null);
  const triggerRef = useRef<HTMLImageElement | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setImage(null), []);

  useEffect(() => {
    const images = document.querySelectorAll<HTMLImageElement>('.editorial-prose img');
    images.forEach((img) => {
      if (!isLightboxImage(img)) return;
      if (!img.hasAttribute('tabindex')) img.tabIndex = 0;
      if (!img.hasAttribute('role')) img.setAttribute('role', 'button');
      if (!img.hasAttribute('aria-label')) {
        img.setAttribute('aria-label', img.alt ? `View image: ${img.alt}` : 'View image');
      }
    });

    const openImage = (img: HTMLImageElement) => {
      if (!isLightboxImage(img)) return;
      const figure = img.closest('figure');
      const caption = figure?.querySelector('figcaption')?.textContent?.trim();
      triggerRef.current = img;
      setImage({
        src: img.src,
        alt: img.alt || '',
        caption: caption || img.alt || undefined,
      });
    };

    const handleClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;

      const img = target.closest<HTMLImageElement>('img');
      if (!img || !isLightboxImage(img)) return;

      event.preventDefault();
      openImage(img);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;

      const target = event.target;
      if (!(target instanceof HTMLImageElement) || !isLightboxImage(target)) return;

      event.preventDefault();
      openImage(target);
    };

    document.addEventListener('click', handleClick);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('click', handleClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!image) return;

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
  }, [image, close]);

  if (!image || typeof document === 'undefined') return null;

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
        aria-label={image.caption || 'Image preview'}
        className="pointer-events-none relative flex h-full w-full items-center justify-center"
      >
        <button
          ref={closeRef}
          type="button"
          onClick={close}
          aria-label="Close image preview"
          className="pointer-events-auto absolute right-0 top-0 z-10 inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[var(--overlay-hover)] bg-[var(--overlay-control)] text-[var(--text-inverse)] backdrop-blur-md transition-[background-color,transform] duration-200 ease-[var(--ease-out)] hover:bg-[var(--overlay-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--text-inverse)]"
        >
          <CloseIcon />
        </button>

        <div className="lightbox-panel pointer-events-auto flex max-h-full w-full max-w-6xl flex-col items-center gap-4 sm:gap-5">
          <img
            src={image.src}
            alt={image.alt}
            draggable="false"
            className="max-h-[78vh] w-auto max-w-full object-contain shadow-[var(--shadow-lightbox)]"
          />

          {image.caption && (
            <p className="m-0 max-w-2xl text-center text-sm font-medium leading-snug text-[var(--overlay-caption)]">
              {image.caption}
            </p>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default CaseStudyLightbox;
