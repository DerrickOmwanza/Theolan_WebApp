// Fonts are self-hosted, and every font the design names is one that actually loads
// (audits #136, #137).
//
// DM Sans (body) and Cormorant Garamond (headings) used to be requested from Google's font
// servers through a render-blocking <link>. Each is now one same-origin, preloaded, year-cached
// variable file. This test keeps the pieces in step — the preloads, the @font-face rules, the
// files, the cache header and the CSP — and guards against the bug found while doing it: the
// design named a heading font, "Cormorant Garant", that does not exist (Google returns HTTP 400),
// so it never loaded and every heading silently fell back to Georgia / the device's serif for
// the site's whole life. (Frontend files are read as text; the repo has no frontend test runner.)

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
    display: body.match(/font-display:\s*([^;]+);/)?.[1].trim(),
    sizeAdjust: body.match(/size-adjust:\s*([\d.]+)%/)?.[1]
  };
});
const preloads = [...html.matchAll(/<link\s+rel="preload"\s+as="font"[^>]*>/g)].map((m) => m[0]);
const attr = (tag, name) => tag.match(new RegExp(`${name}="([^"]*)"`))?.[1];
const publicFile = (url) => path.join(frontend, 'public', url);

const csp = vercel.headers.flatMap((h) => h.headers).find((h) => h.key === 'Content-Security-Policy').value;
const directive = (name) => csp.split(';').map((d) => d.trim()).find((d) => d.startsWith(`${name} `)) || '';

const FAMILIES = ['DM Sans', 'Cormorant Garamond'];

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

describe.each(FAMILIES)('%s: the @font-face, the preload and the file agree', (family) => {
  const face = fontFaces.find((f) => f.family === family);

  it('is declared as one variable woff2 covering weights 400-700, with a swap fallback', () => {
    expect(face).toBeDefined();
    expect(face.format).toBe('woff2');
    expect(face.weight).toBe('400 700');
    expect(face.display).toBe('swap');
  });

  it('is preloaded — exactly the file its @font-face uses — with crossorigin', () => {
    const tag = preloads.find((p) => attr(p, 'href') === face.src);
    expect(tag).toBeDefined();
    expect(attr(tag, 'type')).toBe('font/woff2');
    // without crossorigin the browser downloads a preloaded font twice
    expect(tag).toMatch(/\bcrossorigin\b/);
  });

  it('the file exists, is a real WOFF2, is small, and its name carries a content hash', () => {
    const file = publicFile(face.src);
    expect(fs.existsSync(file)).toBe(true);
    const bytes = fs.readFileSync(file);
    expect(bytes.toString('latin1', 0, 4)).toBe('wOF2');
    expect(bytes.length).toBeLessThan(60 * 1024);
    expect(face.src).toMatch(/\.[0-9a-f]{8}\.woff2$/);
  });
});

describe('the heading font\'s two design corrections (audit #137)', () => {
  const face = fontFaces.find((f) => f.family === 'Cormorant Garamond');

  // Every heading size was chosen while the site was actually showing Georgia (the real font never
  // loaded). Cormorant has a much smaller x-height, so at the same size it read noticeably smaller;
  // size-adjust restores the visual scale in one place instead of editing ~90 heading classes.
  it('scales Cormorant up a little (size-adjust) so headings keep the size the layouts were built around', () => {
    expect(face.sizeAdjust).toBeDefined();
    expect(Number(face.sizeAdjust)).toBeGreaterThan(100);
    expect(Number(face.sizeAdjust)).toBeLessThanOrEqual(125);
  });

  it('DM Sans is left unscaled', () => {
    expect(fontFaces.find((f) => f.family === 'DM Sans').sizeAdjust).toBeUndefined();
  });

  // Cormorant's default numerals are old-style (the 1 looks like a capital I: "I+ Years Experience").
  it('turns on lining numerals for every heading and for .font-heading elements', () => {
    // strip comments first: the explanation above the rule would otherwise be read as part of a selector
    const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = cssNoComments.match(/([^{}]*)\{\s*font-feature-settings:\s*"lnum"\s*1;\s*\}/s);
    expect(rule).not.toBeNull();
    const selectors = rule[1].split(',').map((s) => s.trim()).filter(Boolean);
    for (const sel of ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', '.font-heading']) expect(selectors).toContain(sel);
  });
});

describe('the font set as a whole', () => {
  it('declares exactly the two families, and every preload belongs to one of them', () => {
    expect(fontFaces.map((f) => f.family).sort()).toEqual([...FAMILIES].sort());
    const declared = new Set(fontFaces.map((f) => f.src));
    for (const tag of preloads) expect(declared.has(attr(tag, 'href'))).toBe(true);
    expect(preloads).toHaveLength(FAMILIES.length);
  });

  it('ships its attribution and licence notes next to the fonts', () => {
    const readme = fs.readFileSync(publicFile('/fonts/README.md'), 'utf8');
    expect(readme).toMatch(/SIL Open Font License/);
    expect(readme).toMatch(/DM Sans/);
    expect(readme).toMatch(/Cormorant Garamond/);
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

  it('found both the heading and body families in the Tailwind config', () => {
    expect(named.map((n) => n.role).sort()).toEqual(['body', 'heading']);
  });

  it('names the real fonts: DM Sans for the body, Cormorant Garamond for headings', () => {
    expect(named.find((n) => n.role === 'body').family).toBe('DM Sans');
    // NOT "Cormorant Garant" — that misspelling is not a font, never loaded, and left every
    // heading in Georgia until audit #137.
    expect(named.find((n) => n.role === 'heading').family).toBe('Cormorant Garamond');
  });

  it('has an @font-face for every named font — no phantom fonts', () => {
    const neverLoaded = named.filter((n) => !loaded.has(n.family)).map((n) => n.family);
    expect(neverLoaded).toEqual([]);
  });
});

describe('label-sized headings use the body font (audit #138)', () => {
  // Every <h1>-<h6> gets the display font (Cormorant Garamond) from the base stylesheet. That is right
  // for titles, but a heading that is only styled as a small LABEL (text-xs / text-sm, 12-14px) — an
  // analytics tile caption, a footer column title, a sub-label — becomes thin and faint in a display serif.
  // Those must opt out with `font-body`. Card titles at text-base and up are real titles and stay as they are.
  const walk = (dir) =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = path.join(dir, e.name);
      return e.isDirectory() ? walk(p) : [p];
    });

  it('no heading tag is set at text-xs or text-sm without font-body', () => {
    const offenders = [];
    for (const file of walk(path.join(frontend, 'src')).filter((f) => f.endsWith('.jsx'))) {
      const source = fs.readFileSync(file, 'utf8');
      for (const m of source.matchAll(/<h[1-6]\b[^>]*\bclassName="([^"]*)"/g)) {
        const classes = m[1].split(/\s+/);
        const small = classes.some((c) => c === 'text-xs' || c === 'text-sm');
        if (small && !classes.includes('font-body') && !classes.includes('font-heading')) {
          const line = source.slice(0, m.index).split('\n').length;
          offenders.push(`${path.relative(frontend, file)}:${line}  ${m[1].slice(0, 70)}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('the analytics tile label (the case that prompted this rule) opts out', () => {
    const analytics = read('src/pages/admin/AnalyticsPage.jsx');
    expect(analytics).toMatch(/<h3 className="font-body text-xs sm:text-sm/);
  });
});
