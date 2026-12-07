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
    <h1
      className={`text-center text-[clamp(1.35rem,2.3vw,1.85rem)] leading-[1.34] tracking-[-0.015em] text-[var(--text-secondary)] font-medium ${className}`}
    >
      <span className="hero-reveal-block" style={lineReveal(60, 880, 540, 18)}>
        Hey, I&apos;m{' '}
        <span className="hero-avatar-badge inline-flex items-center justify-center align-[-0.22em] mx-[0.08em] w-[1.22em] h-[1.22em] rounded-lg overflow-hidden bg-[var(--bg-card-inner)] ring-1 ring-black/10 shadow-[0_2px_8px_rgba(17,17,20,0.08)]">
          <img
            src={avatarSrc}
            alt={avatarAlt}
            aria-hidden={avatarAlt === '' ? true : undefined}
            className="w-full h-full object-cover block"
            loading="eager"
            decoding="async"
          />
        </span>{' '}
        <FigmaFrameText href="/about" ariaLabel="About Fanindra Maharana">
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
  );
};
