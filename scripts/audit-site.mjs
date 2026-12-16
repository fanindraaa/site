// Run against a fresh static build. No network or browser required.
import assert from 'node:assert/strict';
import { existsSync, globSync, readFileSync } from 'node:fs';
import { imageMetadata } from 'astro/assets/utils';

const read = path => readFileSync(path, 'utf8');
const pages = globSync('dist/**/*.html');
const sitemap = new Set([...read('dist/sitemap-0.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]));
const canonicalUrls = new Set();
const titles = new Set();
const descriptions = new Set();
const images = new Map();
const links = new Map();

async function checkImage(path, width, height) {
  if (!path.startsWith('/')) return;
  if (!images.has(path)) images.set(path, await imageMetadata(readFileSync('dist' + path), path));
  const actual = images.get(path);
  assert.equal(actual.width, Number(width), path + ' width');
  if (height) assert.equal(actual.height, Number(height), path + ' height');
}

for (const file of pages) {
  const html = read(file);
  const head = html.split('</head>')[0];
  const meta = key => head.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`))?.[1];
  const title = head.match(/<title>(.+?)<\/title>/)?.[1];
  const description = meta('description');
  assert.equal(html.match(/<h1\b/g)?.length, 1, file + ' heading');
  assert(title && !titles.has(title), file + ' title');
  assert(description && !descriptions.has(description), file + ' description');
  titles.add(title);
  descriptions.add(description);

  if (file === 'dist/404.html') {
    assert(meta('robots')?.includes('noindex'), '404 should not be indexed');
  } else {
    const url = head.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
    assert(url && new URL(url).protocol === 'https:', file + ' canonical');
    assert.equal(new URL(url).pathname, file.slice(4, -'index.html'.length), file);
    assert.equal(meta('og:url'), url, file);
    assert.equal(meta('twitter:image'), meta('og:image'), file);
    const schema = JSON.parse(head.match(/<script type="application\/ld\+json">(.+?)<\/script>/)?.[1]);
    assert.equal(schema.url, url, file);
    assert.equal(schema.image, meta('og:image'), file);
    await checkImage(new URL(schema.image).pathname, meta('og:image:width'), meta('og:image:height'));
    canonicalUrls.add(url);
    links.set(url, [...html.matchAll(/<a\s[^>]*?href="(\/[^"]*)"/g)]
      .map(m => new URL(m[1].split('#')[0], url).href));
  }

  for (const [, path] of html.matchAll(/\s(?:src|href)="(\/[^"?#]*)/g)) {
    assert(existsSync('dist' + path), file + ' missing ' + path);
  }
  for (const [tag] of html.matchAll(/<img\b[^>]*>/g)) {
    const attrs = Object.fromEntries([...tag.matchAll(/\s([\w-]+)="([^"]*)"/g)].map(m => m.slice(1)));
    assert('alt' in attrs && attrs.width && attrs.height, file + ' ' + tag);
    await checkImage(attrs.src, attrs.width, attrs.height);
    for (const candidate of attrs.srcset?.split(',') ?? []) {
      const [src, width] = candidate.trim().split(/\s+/);
      await checkImage(src, parseInt(width, 10));
    }
  }
  if (html.includes('class="editorial-prose"')) {
    assert(html.includes('href="#results"') && html.includes('id="results"'), file + ' outcome link');
  }
}
assert.deepEqual(canonicalUrls, sitemap, 'Sitemap must match indexable pages');
const reachable = new Set([...sitemap].filter(url => new URL(url).pathname === '/'));
for (const page of reachable) {
  for (const link of links.get(page) ?? []) {
    if (sitemap.has(link)) reachable.add(link);
  }
}
assert.deepEqual(reachable, sitemap, 'All indexable pages must be reachable from the homepage');

// Keep design colours in the theme and the canvas palettes.
for (const file of globSync('src/**/*.{css,astro,tsx,ts,mdx}')) {
  if (file.endsWith('/tokens.css') || file.endsWith('/canvasTokens.ts')) continue;
  assert.doesNotMatch(read(file), /(?:#[a-f0-9]{3,8}\b|(?:rgb|hsl)a?\(\d|(?:bg|text|border|ring)-(?:white|black)\b)/i, file);
}
console.log(`Checked ${pages.length} pages, ${sitemap.size} canonical URLs and ${images.size} images.`);
