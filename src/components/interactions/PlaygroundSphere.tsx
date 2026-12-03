import React, { useMemo } from 'react';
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

export const PlaygroundSphere: React.FC = () => {
  const items: InfiniteMenuItem[] = useMemo(
    () =>
      funItems
        .filter((item) => Boolean(item.coverImage))
        .map((item) => ({
          image: item.coverImage as string,
          title: item.title,
          description: item.subtext,
          link: item.href,
          actionText: item.actionText,
        })),
    []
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
          autoplay={3}
          grayscale={true}
          dim={0.5}
          intro={true}
          showInfo={true}
          theme="light"
          accentColor="#120f17"
          renderInfo={(item, _index, moving) => (
            <div
              className={`absolute left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-md flex flex-col items-center gap-2.5 text-center transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                moving
                  ? 'opacity-0 translate-y-2 pointer-events-none'
                  : 'opacity-100 translate-y-0'
              }`}
              style={{
                top: 'calc(50% + var(--infinite-menu-tile-y, var(--infinite-menu-tile, 150px)) - var(--infinite-menu-shift, 0px) + 16px)',
              }}
            >
            {item.title && (
              <h2 className="m-0 text-base sm:text-lg font-semibold tracking-[-0.02em] text-[var(--text-emphasis)] leading-snug text-balance [text-shadow:0_2px_18px_rgba(255,255,255,0.85)]">
                {item.title}
              </h2>
            )}

            {item.link && (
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
                  <ExternalArrowIcon />
                </span>
              </a>
            )}
          </div>
        )}
        />
      </div>

      <p className="pointer-events-none select-none absolute bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 text-sm font-medium text-[var(--text-tertiary)] tracking-[-0.01em] whitespace-nowrap">
        Drag to explore
      </p>
    </section>
  );
};

export default PlaygroundSphere;
