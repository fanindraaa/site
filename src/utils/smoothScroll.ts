import Lenis from 'lenis';

let lenisInstance: Lenis | null = null;

/**
 * Initializes Lenis smooth scrolling on the window.
 * Safe to call across standard page loads and Astro client-side navigations.
 */
export function initSmoothScroll(): Lenis | null {
  if (typeof window === 'undefined') return null;

  if (lenisInstance) {
    lenisInstance.destroy();
    lenisInstance = null;
  }

  lenisInstance = new Lenis({
    autoRaf: true,
    lerp: 0.1,
    smoothWheel: true,
    anchors: { offset: -72 },
    allowNestedScroll: true,
    stopInertiaOnNavigate: true,
    respectReducedMotion: true,
  });

  return lenisInstance;
}

/**
 * Destroys the active Lenis instance if one exists.
 */
export function destroySmoothScroll(): void {
  if (!lenisInstance) return;
  lenisInstance.destroy();
  lenisInstance = null;
}

export function getLenis(): Lenis | null {
  return lenisInstance;
}
