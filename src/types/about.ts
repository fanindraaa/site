import type { CursorIconName } from '../components/interactions/CustomCursor';

export interface ExperienceEntry {
  period: string;
  company: string;
  role: string;
  highlight?: boolean;
}

export interface GalleryPhoto {
  src: string;
  alt: string;
  cursorText: string;
  cursorIcon?: CursorIconName;
  aspectRatio?: string;
  href?: string;
}

export interface GallerySection {
  title: string;
  columns?: 1 | 2 | 3 | 4;
  hideTitle?: boolean;
  numberLabel?: string;
  photos: GalleryPhoto[];
}
