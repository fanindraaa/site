import {
  type CaseStudyType,
  type Project,
  type ProjectFrontmatter,
} from '../types/project';
import { splitCommaList } from './media';

interface ProjectModule {
  frontmatter?: ProjectFrontmatter;
  url?: string;
}

const projectModules = import.meta.glob<ProjectModule>(
  '../pages/projects/**/*.{md,mdx}',
  { eager: true }
);

function normalizeHref(rawPath: string): string {
  let path = rawPath.trim();
  if (!path.startsWith('/')) path = `/${path}`;
  if (!path.endsWith('/')) path = `${path}/`;
  return path;
}

function filePathToHref(filePath: string): string {
  const withoutPrefix = filePath.replace(/^\.\.\/pages/, '');
  const withoutExt = withoutPrefix.replace(/\.(mdx|md)$/i, '');
  const withoutIndex = withoutExt.replace(/\/index$/i, '');
  return normalizeHref(withoutIndex);
}

function slugToTitle(slug: string): string {
  const leaf = slug.split('/').filter(Boolean).pop() || 'Project';
  return leaf
    .split(/[-_]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function inferParentFromHref(href: string): { parentTitle: string; parentHref: string } {
  const segments = href.split('/').filter(Boolean);
  // e.g. /projects/hopr/flyover-hopins/ -> ['projects', 'hopr', 'flyover-hopins']
  if (segments.length >= 3 && segments[0] === 'projects') {
    const parentSlug = segments[1];
    return {
      parentTitle: slugToTitle(parentSlug),
      parentHref: `/projects/${parentSlug}/`,
    };
  }
  return { parentTitle: 'Work', parentHref: '/' };
}

const MONTH_MAP: Record<string, number> = {
  january: 1,
  jan: 1,
  february: 2,
  feb: 2,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  may: 5,
  june: 6,
  jun: 6,
  july: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sep: 9,
  sept: 9,
  october: 10,
  oct: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12,
};

export function parseTimelineDate(timeline: string): number {
  if (!timeline) return 0;

  const allYears = timeline.match(/\b(?:19|20)\d{2}\b/g);
  if (!allYears || allYears.length === 0) return 0;

  const latestYear = Number.parseInt(allYears[allYears.length - 1], 10);

  // If there is a range (e.g. "July - November 2025"), prioritize the end segment
  const segments = timeline.split(/[-–—]|(?:\bto\b)/i).map((s) => s.trim()).filter(Boolean);
  const endSegment = segments[segments.length - 1] || timeline;

  let month = 0;
  const words = endSegment.toLowerCase().match(/[a-z]+/g) || [];
  for (const w of words) {
    if (MONTH_MAP[w]) {
      month = MONTH_MAP[w];
    }
  }
  if (!month) {
    const allWords = timeline.toLowerCase().match(/[a-z]+/g) || [];
    for (const w of allWords) {
      if (MONTH_MAP[w]) {
        month = MONTH_MAP[w];
      }
    }
  }

  return latestYear * 100 + month;
}

function extractLatestYear(timeline: string): string {
  const matches = timeline.match(/\b(19|20)\d{2}\b/g);
  if (!matches || matches.length === 0) return '';
  return matches[matches.length - 1];
}

function toProject(filePath: string, mod: ProjectModule): Project {
  const fm = mod.frontmatter || {};
  const href = mod.url ? normalizeHref(mod.url) : filePathToHref(filePath);
  const slug = href.replace(/^\/projects\//, '').replace(/\/$/, '');

  const inferredParent = inferParentFromHref(href);
  const title = fm.title?.trim() || slugToTitle(slug);
  const subtitle = fm.subtitle?.trim() || '';
  const overview = fm.overview?.trim() || '';
  const timeline = fm.timeline?.trim() || '';
  const year = fm.year?.trim() || extractLatestYear(timeline);
  const status = fm.status?.trim() || 'Shipped';
  const scope = fm.scope?.trim() || '';
  const role = fm.role?.trim() || splitCommaList(scope, 2).join(', ');
  const deliverables = fm.deliverables?.trim() || '';
  const category = fm.category?.trim() || splitCommaList(scope, 1)[0] || '';
  const parentTitle = fm.parentTitle?.trim() || inferredParent.parentTitle;
  const parentHref = fm.parentHref?.trim() || inferredParent.parentHref;
  const coverImage = fm.coverImage?.trim() || undefined;
  const coverAlt = fm.coverAlt?.trim() || `${title} cover image`;
  const caseStudyType: CaseStudyType =
    fm.caseStudyType === 'featured' || fm.featured === true ? 'featured' : 'default';
  const featured = caseStudyType === 'featured';

  return {
    slug,
    href,
    title,
    subtitle,
    overview,
    timeline,
    year,
    status,
    scope,
    role,
    deliverables,
    category,
    parentTitle,
    parentHref,
    coverImage,
    coverAlt,
    caseStudyType,
    featured,
    order: typeof fm.order === 'number' ? fm.order : undefined,
    draft: Boolean(fm.draft),
  };
}

function compareProjects(a: Project, b: Project): number {
  const aHasOrder = typeof a.order === 'number';
  const bHasOrder = typeof b.order === 'number';

  if (aHasOrder && bHasOrder && a.order !== b.order) {
    return (a.order as number) - (b.order as number);
  }
  if (aHasOrder !== bHasOrder) {
    return aHasOrder ? -1 : 1;
  }

  const aDate = parseTimelineDate(a.timeline);
  const bDate = parseTimelineDate(b.timeline);
  if (aDate !== bDate) {
    return bDate - aDate;
  }

  const aYear = Number.parseInt(a.year, 10) || 0;
  const bYear = Number.parseInt(b.year, 10) || 0;
  if (aYear !== bYear) {
    return bYear - aYear;
  }

  return a.title.localeCompare(b.title);
}

export function getAllProjects(): Project[] {
  return Object.entries(projectModules)
    .map(([filePath, mod]) => toProject(filePath, mod))
    .filter((project) => !project.draft)
    .sort(compareProjects);
}

export function getProjectsByParent(parentTitle: string): Project[] {
  const normalized = parentTitle.trim().toLowerCase();
  return getAllProjects().filter(
    (project) => project.parentTitle.trim().toLowerCase() === normalized
  );
}

/**
 * Splits a list of projects into featured and non-featured collections.
 */
export function partitionProjectsByFeatured(projects: Project[]): {
  featured: Project[];
  others: Project[];
} {
  const featured: Project[] = [];
  const others: Project[] = [];
  for (const project of projects) {
    if (project.caseStudyType === 'featured') featured.push(project);
    else others.push(project);
  }
  return { featured, others };
}
