import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import mdx from '@astrojs/mdx';
import tailwindcss from '@tailwindcss/vite';
import caseStudyComponents from './src/integrations/caseStudyComponents.mjs';

// https://astro.build/config
export default defineConfig({
  site: 'https://fanindra.me',
  integrations: [react(), caseStudyComponents(), mdx()],
  vite: {
    plugins: [tailwindcss()],
  },
});
