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
