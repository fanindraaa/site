import type { CursorIconName } from '../components/interactions/CustomCursor';

export interface HoprExplorationImage {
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
  images: HoprExplorationImage[];
}
