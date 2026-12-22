import React from 'react';
import { FigmaFrameText } from './FigmaFrameText';
import { RacingSmokeText } from './RacingSmokeText';

export interface HeroTextProps {
  /** Small inline portrait image next to Fanindra's name. */
  avatarSrc?: string;
  avatarAlt?: string;
  className?: string;
}

/**
 * One wave, top to bottom: the name leads, the supporting lines follow with
 * tightening gaps, and every line rises from the same place on the same curve.
 */
const lineReveal = (
  delay: number,
  duration: number,
  fadeDuration: number,
  rise: number
): React.CSSProperties =>
  ({
    '--reveal-delay': `${delay}ms`,
    '--reveal-duration': `${duration}ms`,
    '--reveal-fade-duration': `${fadeDuration}ms`,
    '--hero-rise': `${rise}px`,
  }) as React.CSSProperties;

/**
 * Interactive hero headline component combining an inline avatar,
 * a Figma-style measured selection frame, and a racing text phrase
 * with motion blur, chromatic aberration, and spark lines.
 */
export const HeroText: React.FC<HeroTextProps> = ({
  avatarSrc = '/images/me.webp',
  avatarAlt = '',
  className = '',
}) => {
  return (
    <>
      <h1
        className={`text-center text-hero leading-hero tracking-hero text-[var(--text-secondary)] font-medium ${className}`}
      >
        <span className="hero-reveal-block" style={lineReveal(60, 880, 540, 18)}>
          Hey, I&apos;m{' '}
          <span className="hero-avatar-badge inline-flex items-center justify-center align-[-0.22em] mx-[0.08em] w-[1.22em] h-[1.22em] rounded-lg overflow-hidden bg-[var(--bg-card-inner)] ring-1 ring-[var(--border-default)] shadow-[var(--shadow-avatar)]">
            <img
              src={avatarSrc}
              width={96}
              height={96}
              alt={avatarAlt}
              aria-hidden={avatarAlt === '' ? true : undefined}
              className="w-full h-full object-cover block"
              loading="eager"
              decoding="async"
            />
          </span>{' '}
          <FigmaFrameText href="/about/" ariaLabel="About Fanindra Maharana">
            Fanindra.
          </FigmaFrameText>
        </span>
        <span className="hero-reveal-block" style={lineReveal(160, 800, 490, 14)}>
          A <FigmaFrameText>Product Designer</FigmaFrameText> who enjoys
        </span>
        <span className="hero-reveal-block" style={lineReveal(240, 780, 470, 14)}>
          building consumer products
        </span>
        <span className="hero-reveal-block" style={lineReveal(310, 740, 450, 14)}>
          in <RacingSmokeText>fast-paced environments</RacingSmokeText>
        </span>
      </h1>

      <div
        className="hero-reveal-block mt-5 sm:mt-6"
        style={lineReveal(400, 720, 440, 10)}
      >
        <p className="mx-auto flex w-fit flex-wrap items-center justify-center gap-x-[0.45em] gap-y-2 leading-none text-[var(--text-tertiary)]">
          <span>Currently designing</span>
          <a
            href="https://www.hopr.mobi"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Hopr (opens in a new tab)"
            className="inline-flex items-center rounded-sm transition-opacity duration-150 ease-[var(--ease-out)] hover:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-[4px] focus-visible:outline-[var(--accent)]"
          >
            <img
              src="/images/Hopr.svg"
              alt="Hopr"
              width={56}
              height={30}
              className="block h-[1.12em] w-auto"
              loading="eager"
              decoding="async"
            />
          </a>
          <span className="inline-flex items-center gap-[0.4em]">
            <span>by</span>
            <span className="inline-flex items-center">
              <img
                src="/images/rapido.svg"
                alt="Rapido"
                width={30}
                height={13}
                className="block h-[1.5em] w-auto"
                loading="eager"
                decoding="async"
              />
            </span>
          </span>
        </p>
      </div>
    </>
  );
};
