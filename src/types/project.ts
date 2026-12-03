import type { MaxWidthProp } from '../utils/media';

export type CaseStudyType = 'featured' | 'default';

export interface ProjectFrontmatter {
  title?: string;
  subtitle?: string;
  overview?: string;
  collaborators?: string;
  role?: string;
  scope?: string;
  deliverables?: string;
  timeline?: string;
  status?: string;
  parentTitle?: string;
  parentHref?: string;
  coverImage?: string;
  coverAlt?: string;
  coverCaption?: string;
  coverMaxWidth?: MaxWidthProp;
  year?: string;
  category?: string;
  caseStudyType?: CaseStudyType;
  featured?: boolean;
  order?: number;
  draft?: boolean;
}

export interface Project {
  slug: string;
  href: string;
  title: string;
  subtitle: string;
  overview: string;
  timeline: string;
  year: string;
  status: string;
  scope: string;
  role: string;
  deliverables: string;
  category: string;
  parentTitle: string;
  parentHref: string;
  coverImage?: string;
  coverAlt: string;
  caseStudyType: CaseStudyType;
  featured: boolean;
  order?: number;
  draft: boolean;
}
