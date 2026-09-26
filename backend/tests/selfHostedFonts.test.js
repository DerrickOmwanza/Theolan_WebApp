// Fonts are self-hosted, and every font the design names is one that actually loads (audit #136).
//
// DM Sans used to come from fonts.googleapis.com through a render-blocking <link>. It is now
// one same-origin, preloaded, year-cached file. This test keeps the pieces in step — the
// preload, the @font-face, the file, the cache header and the CSP — and guards against the
// bug found while doing it: the design named a font, "Cormorant Garant", that does not exist
// on Google Fonts (HTTP 400), so it never loaded and every heading silently fell back to
// Georgia / the device's serif. (Frontend files are read as text; the repo has no frontend
// test runner installed.)

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.join(here, '../../frontend');
const read = (rel) => fs.readFileSync(path.join(frontend, rel), 'utf8');

const html = read('index.html');
const css = read('src/styles/index.css');
const tailwind = read('tailwind.config.js');
const vercel = JSON.parse(read('vercel.json'));

const fontFaces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => {
  const body = m[1];
  return {
    family: body.match(/font-family:\s*"([^"]+)"/)?.[1],
    src: body.match(/url\("([^"]+)"\)/)?.[1],
    format: body.match(/format\("([^"]+)"\)/)?.[1],
    weight: body.match(/font-weight:\s*([^;]+);/)?.[1].trim(),
    display: body.match(/font-display:\s*([^;]+);/)?.[1].trim()
  };
});
const preload = html.match(/<link\s+rel="preload"\s+as="font"[^>]*>/s)?.[0] || '';
const attr = (tag, name) => tag.match(new RegExp(`${name}="([^"]*)"`))?.[1];
const publicFile = (url) => path.join(frontend, 'public', url);

const csp = vercel.headers.flatMap((h) => h.headers).find((h) => h.key === 'Content-Security-Policy').value;
const directive = (name) => csp.split(';').map((d) => d.trim()).find((d) => d.startsWith(`${name} `)) || '';

describe('no request to Google for fonts any more', () => {
  it('index.html has no Google Fonts stylesheet or preconnect', () => {
    expect(html).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com/);
  });

  it('nothing under src/ pulls fonts from Google either (e.g. an @import)', () => {
    const walk = (dir) =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const p = path.join(dir, e.name);
        return e.isDirectory() ? walk(p) : [p];
      });
    const offenders = walk(path.join(frontend, 'src'))
      .filter((f) => /\.(css|jsx?|html)$/.test(f))
      .filter((f) => /fonts\.googleapis\.com|fonts\.gstatic\.com/.test(fs.readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('the Content-Security-Policy no longer trusts Google\'s font hosts', () => {
    expect(csp).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com/);
    expect(directive('font-src')).toContain("'self'");
    expect(directive('style-src')).toContain("'self'");
  });
});

describe('the DM Sans @font-face, the preload and the file agree', () => {
  const dmSans = fontFaces.find((f) => f.family === 'DM Sans');

  it('declares DM Sans as one variable woff2 covering weights 400-700, with a swap fallback', () => {
    expect(dmSans).toBeDefined();
    expect(dmSans.format).toBe('woff2');
    expect(dmSans.weight).toBe('400 700');
    expect(dmSans.display).toBe('swap');
  });

  it('preloads exactly the file the @font-face uses', () => {
    expect(preload).not.toBe('');
    expect(attr(preload, 'href')).toBe(dmSans.src);
    expect(attr(preload, 'type')).toBe('font/woff2');
  });

  it('marks the preload crossorigin — without it the browser downloads the font twice', () => {
    expect(preload).toMatch(/\bcrossorigin\b/);
  });

  it('the file exists, is a real WOFF2, is small, and its name carries a content hash', () => {
    const file = publicFile(dmSans.src);
    expect(fs.existsSync(file)).toBe(true);
    const bytes = fs.readFileSync(file);
    expect(bytes.toString('latin1', 0, 4)).toBe('wOF2');
    expect(bytes.length).toBeLessThan(60 * 1024);
    expect(dmSans.src).toMatch(/\.[0-9a-f]{8}\.woff2$/);
  });

  it('ships its attribution and licence note next to the font', () => {
    const readme = fs.readFileSync(publicFile('/fonts/README.md'), 'utf8');
    expect(readme).toMatch(/SIL Open Font License/);
    expect(readme).toMatch(/DM Sans/);
  });

  it('is served with a one-year immutable cache header', () => {
    const rule = vercel.headers.find((h) => h.source === '/fonts/(.*)');
    expect(rule).toBeDefined();
    expect(rule.headers).toContainEqual({ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' });
  });
});

describe('every font the design names actually loads', () => {
  // The first family in each Tailwind font stack is the web font the design asks for.
  const named = [...tailwind.matchAll(/(heading|body):\s*\["([^"]+)"/g)].map((m) => ({ role: m[1], family: m[2] }));
  const loaded = new Set(fontFaces.map((f) => f.family));

  // KNOWN GAP, deliberately left as it was so the site's look is unchanged: "Cormorant Garant"
  // is not a real Google font (Google returns HTTP 400), so headings have always rendered in
  // the fallback. If someone fixes it — by loading a real heading font or changing the name —
  // this list must shrink, and the test will say so. A NEW phantom font fails it straight away.
  const KNOWN_NEVER_LOADED = ['Cormorant Garant'];

  it('found both the heading and body families in the Tailwind config', () => {
    expect(named.map((n) => n.role).sort()).toEqual(['body', 'heading']);
  });

  it('the body family has an @font-face', () => {
    expect(loaded.has(named.find((n) => n.role === 'body').family)).toBe(true);
  });

  it('the only named font with no @font-face is the documented "Cormorant Garant" gap', () => {
    const neverLoaded = named.filter((n) => !loaded.has(n.family)).map((n) => n.family);
    expect(neverLoaded).toEqual(KNOWN_NEVER_LOADED);
  });
});
