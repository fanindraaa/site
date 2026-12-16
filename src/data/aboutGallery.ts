import type { ExperienceEntry, GallerySection } from '../types/about';

export const aboutMeta = {
  title: 'Fanindra Maharana | About Me',
};

export const bioParagraphs: string[] = [
  "I'm Fanindra, a product designer who enjoys building consumer products, interaction craft, and AI systems. I started out in computer science, discovered design along the way, and recently completed my M.Des in Interaction Design.",
  "I still love to code for fun. Outside of work, I'm into cricket, movies, Formula 1, geopolitics and memorizing maps. You can probably speak to me about anything!",
];

export const experienceEntries: ExperienceEntry[] = [
  { period: 'Now', company: 'Rapido (Hopr)', role: 'Product Designer' },
  { period: 'Dec 2025 - May 2026', company: 'Rapido (Hopr)', role: 'Product Design Intern' },
  { period: 'July 2025 - Nov 2025', company: 'Cardtree (now Double.ai)', role: 'Product Design Intern · Founding Designer' },
];

export const gallerySections: GallerySection[] = [
  {
    title: 'From Config India',
    photos: [
      {
        src: '/images/about/config/1.webp',
        alt: 'At Config India 2026',
        cursorText: 'At Config India 2026',
      },
      {
        src: '/images/about/config/2.webp',
        alt: 'Words of wisdom',
        cursorText: 'Words of wisdom',
      },
      {
        src: '/images/about/config/3.webp',
        alt: 'Rapido at Config',
        cursorText: 'Rapido at Config',
      },
      {
        src: '/images/about/config/4.webp',
        alt: 'Some good company',
        cursorText: 'Some good company',
      },
    ],
  },
   {
    title: 'Recently',
    photos: [
      {
        src: '/images/about/bike.webp',
        alt: 'XSR 155',
        cursorText: 'XSR 155',
      },
      {
        src: '/images/about/f1.webp',
        alt: 'F1 nights',
        cursorText: 'F1 nights',
      },
    ],
  },
];
