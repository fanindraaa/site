import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import caseStudyComponents from './src/integrations/caseStudyComponents.mjs';

// https://astro.build/config
export default defineConfig({
  site: 'https://fanindra.me',
  integrations: [
    react(),
    caseStudyComponents(),
    mdx(),
    sitemap({ filter: (page) => !page.includes('/404') }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});
