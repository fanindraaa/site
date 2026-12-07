import Lenis from 'lenis';

/**
 * Lenis smoothing intensity (its `lerp` value).
 * Lower values produce a longer, more pronounced glide; higher values feel snappier.
 * 0.06 is intentionally stronger than the library default of 0.1.
 */
const SMOOTH_SCROLL_INTENSITY = 0.06;

let lenisInstance: Lenis | null = null;

/**
 * Initializes Lenis smooth scrolling on the window.
 * Safe to call across standard page loads and Astro client-side navigations.
 */
export function initSmoothScroll(): void {
  if (typeof window === 'undefined') return;

  if (lenisInstance) {
    lenisInstance.destroy();
    lenisInstance = null;
  }

  lenisInstance = new Lenis({
    autoRaf: true,
    lerp: SMOOTH_SCROLL_INTENSITY,
    smoothWheel: true,
    wheelMultiplier: 1.05,
    touchMultiplier: 1.05,
    duration: 1.2,
    anchors: { offset: -72 },
    allowNestedScroll: true,
    stopInertiaOnNavigate: true,
    respectReducedMotion: true,
  });
}

/**
 * Destroys the active Lenis instance if one exists.
 */
export function destroySmoothScroll(): void {
  if (!lenisInstance) return;
  lenisInstance.destroy();
  lenisInstance = null;
}
