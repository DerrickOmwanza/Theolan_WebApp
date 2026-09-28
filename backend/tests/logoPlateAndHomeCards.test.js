// Owner's final corrections (audit #141): the logo sits on a dark plate on generated documents,
// and the homepage slideshow's Partitions card shows a real project photo, not the old stock image.

import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { renderToBuffer } from '@react-pdf/renderer';
import { buildDocumentPdfElement } from '../src/pdf/documentTemplate.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.join(here, '../../frontend');

// Content streams of the PDF, inflated, in document order.
const streams = (pdf) => {
  const text = pdf.toString('latin1');
  const out = [];
  for (const m of text.matchAll(/stream\r?\n/g)) {
    const start = m.index + m[0].length;
    try {
      out.push(zlib.inflateSync(pdf.subarray(start, text.indexOf('endstream', start))).toString('latin1'));
    } catch {
      // not a Flate stream
    }
  }
  return out;
};

const render = (type) =>
  renderToBuffer(
    buildDocumentPdfElement({
      document: { type, number: `${type}-1`, issued_at: '2026-09-21T00:00:00Z', grand_total_kes: 1000, notes: null },
      lineItems: [{ id: 1, description: 'Sliding window', quantity: 1, unit: 'sqm', unit_price_kes: 1000, line_total_kes: 1000 }],
      recipient: { name: 'Sample Client' }
    })
  );

// The page text, in reading order. react-pdf's standard-font text operators are hex strings whose
// byte pairs ARE the WinAnsi character codes (e.g. <5448> = "TH"), so decoding each <..> run and
// concatenating recovers the words. TJ's numeric kerning adjustments between runs are just spacing
// and carry no characters, so they are dropped.
const pageText = (pdf) =>
  streams(pdf)
    .filter((s) => s.includes('BT'))
    .map((s) => [...s.matchAll(/<([0-9a-f]+)>/g)].map((m) => Buffer.from(m[1], 'hex').toString('latin1')).join(''))
    .join(' ');

describe('the salutation greets both genders (a typo shipped "Dear Sir/Mam")', () => {
  it.each(['quotation', 'invoice', 'receipt'])('a %s reads "Dear Sir/Madam,"', async (type) => {
    const text = pageText(await render(type));
    expect(text).toMatch(/Dear Sir\/Madam,/);
    expect(text).not.toMatch(/Sir\/Mam\b/);
  });
});

describe('the document logo sits on a dark plate', () => {
  // #1a1f26 = 26/255, 31/255, 38/255 = 0.102 0.122 0.149 (react-pdf writes fills as "r g b scn")
  const DARK_FILL = /0\.10\d*\s+0\.12\d*\s+0\.14\d*\s+scn/;

  it.each(['quotation', 'invoice', 'receipt'])('a %s fills the dark colour before it draws the logo', async (type) => {
    const content = streams(await render(type)).find((s) => /\/\w+\s+Do\b/.test(s));
    expect(content).toBeDefined();
    const fill = content.search(DARK_FILL);
    const firstImage = content.search(/\/\w+\s+Do\b/);
    expect(fill).toBeGreaterThanOrEqual(0);
    expect(fill).toBeLessThan(firstImage); // plate is painted first, so the logo lands on top of it
  });
});

describe('the homepage Balustrades and Partitions cards (real-looking replacements, no stock leftovers)', () => {
  const page = fs.readFileSync(path.join(frontend, 'src/pages/HomePage.jsx'), 'utf8');
  const cardFor = (title) => page.match(new RegExp(`title: "${title}"[\\s\\S]*?image: "([^"]+)"`))[1];
  const OLD = /partition-glass-frameless|balustrade-post-system\.|aluminium-fabrications-facade\./;
  const TITLES = ['Balustrades', 'Partitions', 'Aluminium Fabrications'];

  it.each(TITLES)('%s points at an existing, content-hashed file that is not the old image', (title) => {
    const card = cardFor(title);
    expect(fs.existsSync(path.join(frontend, 'public', card))).toBe(true);
    expect(card).not.toMatch(OLD);
    expect(card).toMatch(/\.[0-9a-f]{8}\.webp$/);
  });

  it('the three cards use different files, and all are 768x1152 WebP (no cropped-off badge strip left over)', () => {
    const files = TITLES.map(cardFor);
    expect(new Set(files).size).toBe(files.length);
    for (const card of files) {
      const f = fs.readFileSync(path.join(frontend, 'public', card));
      expect(f.toString('latin1', 8, 12)).toBe('WEBP');
      expect(f.length).toBeLessThan(100 * 1024);
      expect(f.toString('latin1', 12, 16)).toBe('VP8 '); // lossy: width/height are 14-bit LE values at bytes 26 / 28
      expect([f.readUInt16LE(26) & 0x3fff, f.readUInt16LE(28) & 0x3fff]).toEqual([768, 1152]);
    }
  });

  it('every slideshow image the page names exists on disk', () => {
    for (const m of page.matchAll(/image: "(\/media\/home_cards\/[^"]+)"/g)) {
      expect(fs.existsSync(path.join(frontend, 'public', m[1]))).toBe(true);
    }
  });
});
