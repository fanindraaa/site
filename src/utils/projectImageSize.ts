import { getImage } from 'astro:assets';
import type { ImageMetadata } from 'astro';

// Keep MDX paths editable and only transform local, still images.
const images = import.meta.glob<{ default: ImageMetadata }>(
  '/public/images/**/*.{avif,jpeg,jpg,png,webp}'
);

async function localImage(src?: string) {
  return (await images[`/public${src}`]?.())?.default;
}

export async function projectImageSize(src?: string, sizes = '100vw') {
  const image = await localImage(src);
  if (!image) return {};
  const { width, height } = image;
  const isHoprMockup = src?.includes('/mockups/');
  const candidates = isHoprMockup ? [800, 1280, 1920, 2560] : [480, 960, 1440];
  const widths = candidates.filter(w => w < width * 0.85);
  if (!widths.length) return { width, height };

  const variants = await Promise.all(widths.map(async w => {
    const resized = await getImage({ src: image, width: w, format: 'webp', quality: isHoprMockup ? 96 : 84 });
    return `${resized.src} ${w}w`;
  }));
  return { width, height, sizes, srcset: [...variants, `${src?.replace(/ /g, '%20')} ${width}w`].join(', ') };
}

export async function socialImage(src?: string) {
  const image = await localImage(src);
  if (!image) return undefined;
  const width = Math.min(image.width, 1200);
  const height = Math.round(width * image.height / image.width);
  const preview = await getImage({ src: image, width, height, format: 'jpg', quality: 86 });
  return { src: preview.src, width, height };
}

export async function tileImage(src: string) {
  const image = await localImage(src);
  if (!image || image.width <= 512) return src;
  const tile = await getImage({ src: image, width: 512, format: 'webp', quality: 82 });
  return tile.src;
}
