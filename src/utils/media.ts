export type MaxWidthPreset = 'full' | 'medium' | 'small';
export type MaxWidthProp = MaxWidthPreset | string | number | boolean | undefined;

/** Video formats rendered with a `<video>` element in galleries/cards. */
export const VIDEO_EXTENSIONS = ['mp4', 'webm'] as const;

/** Still-image formats rendered with an `<img>` element in galleries/cards. */
export const IMAGE_EXTENSIONS = ['png', 'jpeg', 'jpg', 'webp', 'gif', 'avif'] as const;

const extensionOf = (src: string) => {
  const clean = src.split(/[?#]/, 1)[0];
  const dot = clean.lastIndexOf('.');
  return dot >= 0 ? clean.slice(dot + 1).toLowerCase() : '';
};

/** Detects whether a media source should be rendered as a video. */
export function isVideoSource(src?: string | null): boolean {
  if (!src) return false;
  if (/^data:video\//i.test(src)) return true;
  return (VIDEO_EXTENSIONS as readonly string[]).includes(extensionOf(src));
}

/** Detects whether a media source is one of the supported still-image formats. */
export function isImageSource(src?: string | null): boolean {
  if (!src) return false;
  if (/^data:image\//i.test(src)) return true;
  return (IMAGE_EXTENSIONS as readonly string[]).includes(extensionOf(src));
}

export interface ResolvedMaxWidth {
  className: string;
  style?: string;
  /** Raw CSS max-width value when the input resolves to an inline constraint. */
  maxWidth?: string;
}

const MAX_WIDTH_PRESETS: Record<string, MaxWidthProp> = {
  full: false,
  'full-width': false,
  'full width': false,
  medium: 'max-w-4xl',
  md: 'max-w-4xl',
  small: 'max-w-2xl',
  sm: 'max-w-2xl',
};

/**
 * Resolves an optional `maxWidth` prop (named preset, Tailwind `max-w-*` class, number, or CSS length)
 * into Tailwind utility classes and/or an inline CSS `max-width`.
 * Disabled (`{ className: '' }`) when omitted, `false`, empty, `'none'`, or `'full'`.
 */
export function resolveMaxWidth(maxWidth?: MaxWidthProp): ResolvedMaxWidth {
  if (maxWidth === undefined || maxWidth === false || maxWidth === null) {
    return { className: '' };
  }

  if (maxWidth === true) {
    return { className: 'max-w-2xl mx-auto' };
  }

  if (typeof maxWidth === 'number') {
    const value = `${maxWidth}px`;
    return {
      className: 'mx-auto',
      style: `max-width: ${value}`,
      maxWidth: value,
    };
  }

  const normalizedKey = maxWidth.trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(MAX_WIDTH_PRESETS, normalizedKey)) {
    return resolveMaxWidth(MAX_WIDTH_PRESETS[normalizedKey]);
  }

  const trimmed = maxWidth.trim();
  if (!trimmed || trimmed === 'none' || trimmed === 'false') {
    return { className: '' };
  }

  if (trimmed.startsWith('max-w-')) {
    return { className: `${trimmed} mx-auto` };
  }

  const normalized = /^\d+$/.test(trimmed) ? `${trimmed}px` : trimmed;
  return {
    className: 'mx-auto',
    style: `max-width: ${normalized}`,
    maxWidth: normalized,
  };
}

export interface ResolvedAspect {
  hasAspect: boolean;
  className: string;
  style?: string;
}

/**
 * Resolves an optional `aspect` prop (e.g. `'aspect-[16/10]'` or `'16/10'`).
 * When omitted or `'auto'`, returns `{ hasAspect: false, className: '' }` so images keep their natural aspect ratio.
 */
export function resolveAspect(aspect?: string): ResolvedAspect {
  const trimmed = aspect?.trim();
  if (!trimmed || trimmed === 'auto') {
    return { hasAspect: false, className: '' };
  }

  if (trimmed.startsWith('aspect-')) {
    return { hasAspect: true, className: trimmed };
  }

  return {
    hasAspect: true,
    className: '',
    style: `aspect-ratio: ${trimmed}`,
  };
}

/**
 * Splits a comma-separated metadata string (such as `scope` or `role`) into trimmed items.
 */
export function splitCommaList(raw?: string, limit?: number): string[] {
  if (!raw) return [];
  const items = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return typeof limit === 'number' ? items.slice(0, limit) : items;
}

/**
 * Splits a `"Label | Description"` or `"Label - Description"` image title string into parts.
 */
export function splitCaptionParts(title: string): { label: string; description: string } | null {
  const pipeIdx = title.indexOf(' | ');
  const dashIdx = title.indexOf(' - ');
  const sepIdx = pipeIdx > 0 ? pipeIdx : dashIdx > 0 ? dashIdx : -1;
  if (sepIdx <= 0) return null;

  return {
    label: title.slice(0, sepIdx).trim(),
    description: title.slice(sepIdx + 3).trim(),
  };
}
