export type MaxWidthProp = string | number | boolean | undefined;

export interface ResolvedMaxWidth {
  className: string;
  style?: string;
}

/**
 * Resolves an optional `maxWidth` prop into Tailwind utility classes and/or an inline CSS `max-width`.
 * Disabled (`{ className: '' }`) when omitted, `false`, empty, or `'none'`.
 */
export function resolveMaxWidth(maxWidth?: MaxWidthProp): ResolvedMaxWidth {
  if (maxWidth === undefined || maxWidth === false || maxWidth === null) {
    return { className: '' };
  }

  if (maxWidth === true) {
    return { className: 'max-w-2xl mx-auto' };
  }

  if (typeof maxWidth === 'number') {
    return {
      className: 'mx-auto',
      style: `max-width: ${maxWidth}px`,
    };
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
