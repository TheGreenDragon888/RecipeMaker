// TOOLING (not shipped in the app): pick a recipe page's main image from its HTML.
// Order: the Recipe's own `image` in the page's JSON-LD data (the widest one when widths are given),
// then the page's og:image tag. Returns null when neither gives a usable http(s) address.
import * as cheerio from 'cheerio';

export interface ImageCandidate {
  url: string;
  /** Only present when the page's JSON-LD states the image's width. */
  width?: number;
  source: 'json-ld' | 'og:image';
}

interface RawImage {
  url: string;
  width?: number;
}

/** Turns a possibly relative or protocol-relative address into an absolute http(s) one, or null. */
function absoluteUrl(raw: unknown, pageUrl: string): string | null {
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  try {
    const url = new URL(raw.trim(), pageUrl);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

function isRecipe(node: Record<string, unknown>): boolean {
  const type = node['@type'];
  return type === 'Recipe' || (Array.isArray(type) && type.includes('Recipe'));
}

/** Every object in the JSON-LD data, including those inside arrays and an @graph. */
function* walkNodes(data: unknown): Generator<Record<string, unknown>> {
  if (Array.isArray(data)) {
    for (const item of data) yield* walkNodes(item);
  } else if (data !== null && typeof data === 'object') {
    const node = data as Record<string, unknown>;
    yield node;
    if (node['@graph']) yield* walkNodes(node['@graph']);
  }
}

function rawImagesOf(value: unknown, pageUrl: string): RawImage[] {
  if (Array.isArray(value)) return value.flatMap((item) => rawImagesOf(item, pageUrl));
  if (typeof value === 'string') {
    const url = absoluteUrl(value, pageUrl);
    return url ? [{ url }] : [];
  }
  if (value !== null && typeof value === 'object') {
    const object = value as Record<string, unknown>;
    const url = absoluteUrl(object.url ?? object.contentUrl, pageUrl);
    if (!url) return [];
    const width = Number(object.width);
    return [Number.isFinite(width) && width > 0 ? { url, width } : { url }];
  }
  return [];
}

function fromJsonLd($: cheerio.CheerioAPI, pageUrl: string): ImageCandidate | null {
  for (const script of $('script[type="application/ld+json"]').toArray()) {
    let data: unknown;
    try {
      data = JSON.parse($(script).text());
    } catch {
      continue;
    }
    for (const node of walkNodes(data)) {
      if (!isRecipe(node)) continue;
      const images = rawImagesOf(node.image, pageUrl);
      if (images.length === 0) continue;
      const widest = images.reduce((best, image) => ((image.width ?? 0) > (best.width ?? 0) ? image : best));
      return widest.width ? { url: widest.url, width: widest.width, source: 'json-ld' } : { url: images[0].url, source: 'json-ld' };
    }
  }
  return null;
}

function fromOpenGraph($: cheerio.CheerioAPI, pageUrl: string): ImageCandidate | null {
  const url = absoluteUrl($('meta[property="og:image"]').first().attr('content'), pageUrl);
  return url ? { url, source: 'og:image' } : null;
}

export function pickImage(html: string, pageUrl: string): ImageCandidate | null {
  const $ = cheerio.load(html);
  return fromJsonLd($, pageUrl) ?? fromOpenGraph($, pageUrl);
}
