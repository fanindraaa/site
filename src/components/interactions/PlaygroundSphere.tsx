import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import InfiniteMenu, { type InfiniteMenuItem } from './InfiniteMenu';
import { funItems } from '../../data/funItems';

const ExternalArrowIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M7 17L17 7M17 7H9M17 7V15"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const RightArrowIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M5 12h14M13 6l6 6-6 6"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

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

interface PlayLightboxProps {
  item: InfiniteMenuItem;
  onClose: () => void;
}

const PlayLightbox: React.FC<PlayLightboxProps> = ({ item, onClose }) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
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
        onClose();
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
    };
  }, [onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="lightbox-backdrop fixed inset-0 z-[100000] flex items-center justify-center bg-[var(--overlay)] p-4 backdrop-blur-md sm:p-8"
      data-lenis-prevent
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={item.title || 'Play preview'}
        className="pointer-events-none relative flex h-full w-full items-center justify-center"
      >
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close preview"
          className="pointer-events-auto absolute right-0 top-0 z-10 inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[var(--overlay-hover)] bg-[var(--overlay-control)] text-[var(--text-inverse)] backdrop-blur-md transition-[background-color,transform] duration-200 ease-[var(--ease-out)] hover:bg-[var(--overlay-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--text-inverse)]"
        >
          <CloseIcon />
        </button>

        <div className="lightbox-panel pointer-events-auto flex max-h-full w-full max-w-5xl flex-col items-center gap-4 sm:gap-5">
          <img
            src={item.original ?? item.image}
            alt={item.title || ''}
            draggable="false"
            className="max-h-[72vh] w-auto max-w-full object-contain shadow-[var(--shadow-lightbox)]"
          />

          {(item.title || item.description) && (
            <div className="max-w-2xl text-center text-[var(--text-inverse)]">
              {item.title && (
                <h2 className="m-0 text-base font-semibold leading-snug tracking-heading text-balance text-[var(--text-inverse)] sm:text-lg">
                  {item.title}
                </h2>
              )}
              {item.description && (
                <p className="mt-1 text-sm font-medium text-[var(--overlay-caption)]">{item.description}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export const PlaygroundSphere: React.FC<{ tiles: string[] }> = ({ tiles }) => {
  const [lightboxItem, setLightboxItem] = useState<InfiniteMenuItem | null>(null);
  const closeLightbox = useCallback(() => setLightboxItem(null), []);

  const items: InfiniteMenuItem[] = useMemo(
    () =>
      funItems
        .filter((item) => Boolean(item.coverImage))
        .map((item, index) => ({
          image: tiles[index],
          original: item.coverImage,
          title: item.title,
          description: item.subtext,
          link: item.href,
          actionText: item.actionText,
        })),
    [tiles]
  );

  return (
    <section
      className="relative w-full flex-1 min-h-[540px] overflow-hidden"
      aria-label="Playground interactive sphere"
    >
      <div className="absolute inset-0">
        <InfiniteMenu
          items={items}
          count={160}
          tileSize={0.63}
          roundness={0}
          zoom={1.25}
          pullBack={1}
          stretch={0.6}
          inertia={0.6}
          autoplay={lightboxItem ? 0 : 3}
          grayscale={true}
          dim={0.5}
          intro={true}
          showInfo={true}
          theme="light"
          onItemClick={(item) => {
            if (!item.link) setLightboxItem(item);
          }}
          renderInfo={(item, _index, moving) => (
            <div
              className={`absolute left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-md flex flex-col items-center gap-2.5 text-center transition-[opacity,transform] duration-300 ease-[var(--ease-menu)] ${
                moving
                  ? 'opacity-0 translate-y-2 pointer-events-none'
                  : 'opacity-100 translate-y-0'
              }`}
              style={{
                top: 'calc(50% + var(--infinite-menu-tile-y, var(--infinite-menu-tile, 150px)) - var(--infinite-menu-shift, 0px) + 16px)',
              }}
            >
            {item.title && (
              <h2 className="m-0 text-base sm:text-lg font-semibold tracking-heading text-[var(--text-emphasis)] leading-snug text-balance [text-shadow:var(--menu-shadow-light)]">
                {item.title}
              </h2>
            )}

            {item.link ? (
              <a
                href={item.link}
                target={item.link.startsWith('http') ? '_blank' : undefined}
                rel={item.link.startsWith('http') ? 'noopener noreferrer' : undefined}
                aria-label={
                  item.title
                    ? `${item.actionText || 'Open link'}: ${item.title}`
                    : item.actionText || 'Open external link'
                }
                className={`y2k-pill-glass px-4 py-2 text-sm min-h-[38px] ${
                  moving ? 'pointer-events-none' : 'pointer-events-auto'
                }`}
              >
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  <span>{item.actionText || 'Open link'}</span>
                  {item.link.startsWith('http') ? <ExternalArrowIcon /> : <RightArrowIcon />}
                </span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => setLightboxItem(item)}
                aria-label={item.title ? `View ${item.title}` : 'View item'}
                className={`y2k-pill-glass px-4 py-2 text-sm min-h-[38px] ${
                  moving ? 'pointer-events-none' : 'pointer-events-auto'
                }`}
              >
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  <span>{item.actionText || 'View'}</span>
                  <RightArrowIcon />
                </span>
              </button>
            )}
          </div>
        )}
        />
      </div>

      <p className="pointer-events-none select-none absolute bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 text-sm font-medium text-[var(--text-tertiary)] tracking-body whitespace-nowrap">
        Drag to explore
      </p>

      {lightboxItem && (
        <PlayLightbox item={lightboxItem} onClose={closeLightbox} />
      )}
    </section>
  );
};

export default PlaygroundSphere;
