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

describe('the homepage Partitions card', () => {
  const page = fs.readFileSync(path.join(frontend, 'src/pages/HomePage.jsx'), 'utf8');
  const card = page.match(/title: "Partitions"[\s\S]*?image: "([^"]+)"/)[1];

  it('points at a file that exists, and not at the old stock image', () => {
    expect(fs.existsSync(path.join(frontend, 'public', card))).toBe(true);
    expect(card).not.toMatch(/partition-glass-frameless/);
    expect(card).toMatch(/\.[0-9a-f]{8}\.webp$/);
  });

  it('every slideshow image the page names exists on disk', () => {
    for (const m of page.matchAll(/image: "(\/media\/home_cards\/[^"]+)"/g)) {
      expect(fs.existsSync(path.join(frontend, 'public', m[1]))).toBe(true);
    }
  });
});
