// The homepage hero photo must stay small, and its preload must match the page (audit #135).
//
// The hero used to be one 2.3 MB PNG — the heaviest thing a first-time visitor
// downloaded by far. It is now three WebP widths chosen by the browser, and index.html
// preloads the hero so the download starts before the app's JavaScript has run.
//
// The preload only helps if it names EXACTLY the file the page's <img> will pick: the
// same srcset, the same sizes and the same fallback. If the two drift apart the browser
// downloads a second, different file and the preload is wasted. Nothing at build time
// notices, so this test does. (Frontend files are read as text; the repo has no frontend
// test runner installed.)

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.join(here, '../../frontend');
const read = (rel) => fs.readFileSync(path.join(frontend, rel), 'utf8');

const html = read('index.html');
const page = read('src/pages/HomePage.jsx');

const constant = (name) => {
  const match = page.match(new RegExp(`const ${name}\\s*=\\s*\\n?\\s*"([^"]+)"`));
  return match && match[1];
};
const preload = html.match(/<link\s+rel="preload"\s+as="image"[^>]*>/s)?.[0] || '';
const attr = (tag, name) => tag.match(new RegExp(`${name}="([^"]*)"`))?.[1];

const HERO_SRCSET = constant('HERO_SRCSET');
const HERO_SIZES = constant('HERO_SIZES');
const HERO_FALLBACK = constant('HERO_FALLBACK');

const publicFile = (url) => path.join(frontend, 'public', url);
const candidates = (HERO_SRCSET || '').split(',').map((c) => c.trim().split(/\s+/));

describe('the hero preload matches the page', () => {
  it('finds the preload tag and the page constants at all', () => {
    expect(preload).not.toBe('');
    expect(HERO_SRCSET).toBeTruthy();
    expect(HERO_SIZES).toBeTruthy();
    expect(HERO_FALLBACK).toBeTruthy();
  });

  it('preloads the same srcset, sizes and fallback the <img> uses', () => {
    expect(attr(preload, 'imagesrcset')).toBe(HERO_SRCSET);
    expect(attr(preload, 'imagesizes')).toBe(HERO_SIZES);
    expect(attr(preload, 'href')).toBe(HERO_FALLBACK);
  });

  it('both hero <img> elements use the shared constants, so they pick the same file', () => {
    const uses = page.match(/srcSet=\{HERO_SRCSET\}/g) || [];
    expect(uses).toHaveLength(2);
    expect((page.match(/sizes=\{HERO_SIZES\}/g) || []).length).toBe(2);
  });

  it('is marked high priority', () => {
    expect(attr(preload, 'fetchpriority')).toBe('high');
    expect((page.match(/fetchpriority="high"/g) || []).length).toBe(2);
  });
});

describe('the hero files', () => {
  it('lists several widths and every file exists', () => {
    expect(candidates.length).toBeGreaterThanOrEqual(3);
    for (const [url] of candidates) {
      expect(fs.existsSync(publicFile(url))).toBe(true);
    }
    expect(fs.existsSync(publicFile(HERO_FALLBACK))).toBe(true);
  });

  it('declares each width truthfully (the "640w" file really is 640 px wide)', () => {
    for (const [url, descriptor] of candidates) {
      const claimed = parseInt(descriptor, 10);
      const file = fs.readFileSync(publicFile(url));
      // WebP (VP8): "RIFF....WEBPVP8 " — width is the 14-bit little-endian value at byte 26
      const isLossy = file.toString('latin1', 12, 16) === 'VP8 ';
      expect(isLossy).toBe(true);
      const width = file.readUInt16LE(26) & 0x3fff;
      expect(width).toBe(claimed);
    }
  });

  it('keeps every hero file small — the whole point of the change', () => {
    for (const [url] of candidates) {
      expect(fs.statSync(publicFile(url)).size).toBeLessThan(200 * 1024);
    }
  });

  it('is served with a one-year immutable cache header (filenames carry a content hash)', () => {
    const vercel = JSON.parse(read('vercel.json'));
    const rule = vercel.headers.find((h) => h.source === '/media/hero/(.*)');
    expect(rule).toBeDefined();
    expect(rule.headers).toContainEqual({ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' });
    for (const [url] of candidates) expect(url).toMatch(/\.[0-9a-f]{8}\.webp$/);
  });
});

describe('the link-preview image (WhatsApp, Facebook, Twitter)', () => {
  const ogUrl = attr(html.match(/<meta property="og:image" [^>]*>/)?.[0] || '', 'content');

  it('is set, points at the live domain, and is not the 2.3 MB hero photo', () => {
    expect(ogUrl).toMatch(/^https:\/\/theolanalumint\.co\.ke\/images\/og-image\.jpg$/);
    expect(html).not.toMatch(/images\/hero_image\.png/);
  });

  it('is small enough for WhatsApp to show (they skip previews much over ~300 KB)', () => {
    const file = publicFile('images/og-image.jpg');
    expect(fs.existsSync(file)).toBe(true);
    expect(fs.statSync(file).size).toBeLessThan(300 * 1024);
  });

  it('twitter:image agrees with og:image', () => {
    const twitter = attr(html.match(/<meta name="twitter:image" [^>]*>/)?.[0] || '', 'content');
    expect(twitter).toBe(ogUrl);
  });
});
