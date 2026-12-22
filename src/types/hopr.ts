import type { CursorIconName } from '../components/interactions/CustomCursor';

export interface HoprExplorationImage {
  /** Path to an image (png/jpeg/jpg/webp/gif/avif) or video (mp4/webm). */
  src?: string;
  alt: string;
  caption?: string;
  aspectRatio?: string;
  cursorText?: string;
  cursorIcon?: CursorIconName;
}

export interface HoprExplorationSection {
  title: string;
  description: string;
  date?: string;
  status?: string;
  /** Optional card width preset for the horizontal gallery. */
  itemSize?: 'small' | 'default' | 'large';
  images: HoprExplorationImage[];
}
