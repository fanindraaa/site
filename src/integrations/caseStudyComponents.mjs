import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const COMPONENT_EXTENSIONS = new Set(['.astro', '.tsx', '.jsx']);
const VALID_IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const FRONTMATTER_RE = /^\uFEFF?---\r?\n(?:[\s\S]*?\r?\n)?---(?:\r?\n|$)/;
const STANDALONE_IMAGE_RE =
  /^([ \t]*)!\[([^\]]*)\]\(([^)\s]+)(?:\s+(?:"([^"]*)"|'([^']*)'))?\)[ \t]*$/;
const MEDIA_GRID_BLOCK_RE =
  /^([ \t]*)<MediaGrid(\s+[^>]*)?>([\s\S]*?)<\/MediaGrid>/gm;

function splitCaptionParts(title) {
  const pipeIndex = title.indexOf(' | ');
  if (pipeIndex > 0) {
    return {
      label: title.slice(0, pipeIndex).trim(),
      description: title.slice(pipeIndex + 3).trim(),
    };
  }
  const dashIndex = title.indexOf(' - ');
  if (dashIndex > 0) {
    return {
      label: title.slice(0, dashIndex).trim(),
      description: title.slice(dashIndex + 3).trim(),
    };
  }
  return null;
}

function parseMarkdownImages(block) {
  const items = [];
  for (const line of block.split(/\r?\n/)) {
    const match = line.match(STANDALONE_IMAGE_RE);
    if (!match) continue;
    const [, , alt, src, dqTitle, sqTitle] = match;
    const title = (dqTitle ?? sqTitle ?? '').trim();
    const item = { src, alt };
    if (title) {
      const parts = splitCaptionParts(title);
      if (parts) {
        item.label = parts.label;
        if (parts.description) item.description = parts.description;
      } else {
        item.caption = title;
      }
    }
    items.push(item);
  }
  return items;
}

function transformMarkdownMediaShorthands(source) {
  let result = source.replace(MEDIA_GRID_BLOCK_RE, (full, indent, attrs = '', inner) => {
    if (/\bitems\s*=/.test(attrs)) return full;
    const items = parseMarkdownImages(inner);
    if (items.length === 0) return full;
    return `${indent}<MediaGrid${attrs} items={${JSON.stringify(items)}} />`;
  });

  const lines = result.split(/\r?\n/);
  let inFence = false;
  const transformedLines = lines.map((line) => {
    if (/^[ \t]*(?:```|~~~)/.test(line)) {
      inFence = !inFence;
      return line;
    }
    if (inFence) return line;

    const match = line.match(STANDALONE_IMAGE_RE);
    if (!match) return line;

    const [, indent, alt, src, dqTitle, sqTitle] = match;
    const caption = (dqTitle ?? sqTitle ?? '').trim();
    const props = [`src={${JSON.stringify(src)}}`, `alt={${JSON.stringify(alt)}}`];
    if (caption) {
      props.push(`caption={${JSON.stringify(caption)}}`);
    }
    return `${indent}<ImageBlock ${props.join(' ')} />`;
  });

  return transformedLines.join('\n');
}

function getCaseStudyComponents(componentsDir) {
  if (!fs.existsSync(componentsDir)) return [];

  return fs
    .readdirSync(componentsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => {
      const ext = path.extname(entry.name);
      const name = path.basename(entry.name, ext);
      if (!COMPONENT_EXTENSIONS.has(ext) || !VALID_IDENTIFIER.test(name)) {
        return null;
      }
      return {
        name,
        importPath: path.posix.join(componentsDir.replace(/\\/g, '/'), entry.name),
      };
    })
    .filter(Boolean);
}

function hasExistingBinding(body, name) {
  const importDefaultOrNamespace = new RegExp(
    `\\bimport\\s+(?:type\\s+)?(?:[\\w$]+\\s*,\\s*)?(?:\\*\\s+as\\s+)?${name}\\b`
  );
  const importNamed = new RegExp(`\\bimport\\s+(?:type\\s+)?\\{[^}]*\\b${name}\\b[^}]*\\}`);
  const declaration = new RegExp(`\\b(?:const|let|var|function|class)\\s+${name}\\b`);
  return (
    importDefaultOrNamespace.test(body) ||
    importNamed.test(body) ||
    declaration.test(body)
  );
}

/**
 * Automatically expands case study Markdown image shorthands and injects imports
 * for components in `src/components/case-study/` into case study `.mdx` files.
 */
export default function caseStudyComponents() {
  const srcDir = fileURLToPath(new URL('../', import.meta.url)).replace(/\\/g, '/');
  const projectsDir = path.posix.join(srcDir, 'pages/projects/');
  const componentsDir = fileURLToPath(new URL('../components/case-study', import.meta.url));

  const vitePlugin = {
    name: 'case-study-auto-imports',
    enforce: 'pre',
    transform(code, id) {
      const normalizedId = id.replace(/\\/g, '/');
      if (!normalizedId.endsWith('.mdx')) return null;

      const frontmatterMatch = code.match(FRONTMATTER_RE);
      const frontmatterBlock = frontmatterMatch ? frontmatterMatch[0] : '';
      const isCaseStudy =
        normalizedId.startsWith(projectsDir) ||
        frontmatterBlock.includes('CaseStudyLayout');

      if (!isCaseStudy) return null;

      const rawBody = code.slice(frontmatterBlock.length);
      const body = transformMarkdownMediaShorthands(rawBody);
      const components = getCaseStudyComponents(componentsDir);
      const importsToInject = [];

      for (const { name, importPath } of components) {
        const isReferenced = new RegExp(`\\b${name}\\b`).test(body);
        if (isReferenced && !hasExistingBinding(body, name)) {
          importsToInject.push(`import ${name} from ${JSON.stringify(importPath)};`);
        }
      }

      if (importsToInject.length === 0 && body === rawBody) return null;

      const injected = importsToInject.length > 0 ? `\n${importsToInject.join('\n')}\n` : '';
      return {
        code: `${frontmatterBlock}${injected}${body}`,
        map: null,
      };
    },
  };

  return {
    name: 'case-study-components',
    hooks: {
      'astro:config:setup': ({ updateConfig }) => {
        updateConfig({
          vite: {
            plugins: [vitePlugin],
          },
        });
      },
    },
  };
}
