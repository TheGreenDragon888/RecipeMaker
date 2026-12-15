// TOOLING: picking a recipe page's main image from its HTML (tools/recipe-images/pickImage.ts).
import { pickImage } from '../../../tools/recipe-images/pickImage';

const PAGE = 'https://example.com/recipes/spicy-noodles/';

const jsonLd = (data: unknown) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
const page = (head: string) => `<html><head>${head}</head><body></body></html>`;

describe('pickImage', () => {
  it('uses the Recipe image given as a plain URL string', () => {
    const html = page(jsonLd({ '@type': 'Recipe', image: 'https://cdn.example.com/noodles.jpg' }));
    expect(pickImage(html, PAGE)).toEqual({ url: 'https://cdn.example.com/noodles.jpg', source: 'json-ld' });
  });

  it('uses the first URL when the Recipe lists several plain URLs', () => {
    const html = page(jsonLd({ '@type': 'Recipe', image: ['https://cdn.example.com/a.jpg', 'https://cdn.example.com/b.jpg'] }));
    expect(pickImage(html, PAGE)?.url).toBe('https://cdn.example.com/a.jpg');
  });

  it('uses the widest ImageObject when widths are given', () => {
    const html = page(
      jsonLd({
        '@type': 'Recipe',
        image: [
          { '@type': 'ImageObject', url: 'https://cdn.example.com/small.jpg', width: 300 },
          { '@type': 'ImageObject', url: 'https://cdn.example.com/large.jpg', width: 1200 },
          { '@type': 'ImageObject', url: 'https://cdn.example.com/medium.jpg', width: 700 },
        ],
      }),
    );
    expect(pickImage(html, PAGE)).toEqual({ url: 'https://cdn.example.com/large.jpg', width: 1200, source: 'json-ld' });
  });

  it('reads the url of a single ImageObject', () => {
    const html = page(jsonLd({ '@type': 'Recipe', image: { '@type': 'ImageObject', url: 'https://cdn.example.com/one.jpg' } }));
    expect(pickImage(html, PAGE)?.url).toBe('https://cdn.example.com/one.jpg');
  });

  it('finds a Recipe inside an @graph', () => {
    const html = page(
      jsonLd({
        '@graph': [
          { '@type': 'Organization', logo: 'https://cdn.example.com/logo.png' },
          { '@type': 'Recipe', image: 'https://cdn.example.com/graph.jpg' },
        ],
      }),
    );
    expect(pickImage(html, PAGE)?.url).toBe('https://cdn.example.com/graph.jpg');
  });

  it('accepts a Recipe whose @type is a list', () => {
    const html = page(jsonLd({ '@type': ['Article', 'Recipe'], image: 'https://cdn.example.com/multi.jpg' }));
    expect(pickImage(html, PAGE)?.url).toBe('https://cdn.example.com/multi.jpg');
  });

  it('ignores JSON-LD that is not a Recipe and falls back to og:image', () => {
    const html = page(
      jsonLd({ '@type': 'Organization', image: 'https://cdn.example.com/logo.png' }) +
        '<meta property="og:image" content="https://cdn.example.com/og.jpg">',
    );
    expect(pickImage(html, PAGE)).toEqual({ url: 'https://cdn.example.com/og.jpg', source: 'og:image' });
  });

  it('falls back to og:image when the JSON-LD cannot be parsed', () => {
    const html = page('<script type="application/ld+json">{ not json</script><meta property="og:image" content="https://cdn.example.com/og.jpg">');
    expect(pickImage(html, PAGE)?.url).toBe('https://cdn.example.com/og.jpg');
  });

  it('falls back to og:image when the Recipe has no image', () => {
    const html = page(jsonLd({ '@type': 'Recipe', name: 'No photo' }) + '<meta property="og:image" content="https://cdn.example.com/og.jpg">');
    expect(pickImage(html, PAGE)?.source).toBe('og:image');
  });

  it('resolves a relative image URL against the page URL', () => {
    const html = page('<meta property="og:image" content="/images/noodles.jpg">');
    expect(pickImage(html, PAGE)?.url).toBe('https://example.com/images/noodles.jpg');
  });

  it('turns a protocol-relative URL into https', () => {
    const html = page(jsonLd({ '@type': 'Recipe', image: '//cdn.example.com/proto.jpg' }));
    expect(pickImage(html, PAGE)?.url).toBe('https://cdn.example.com/proto.jpg');
  });

  it('returns null when the page has no image at all', () => {
    expect(pickImage(page('<title>Nothing</title>'), PAGE)).toBeNull();
  });

  it('returns null for an og:image that is empty', () => {
    expect(pickImage(page('<meta property="og:image" content="  ">'), PAGE)).toBeNull();
  });

  it('skips an image URL that is not http or https', () => {
    const html = page('<meta property="og:image" content="data:image/png;base64,AAAA">');
    expect(pickImage(html, PAGE)).toBeNull();
  });
});
