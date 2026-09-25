// The authorised signature on quotations, invoices and receipts (audit #132).
//
// The template renders through @react-pdf/renderer, which writes every embedded
// image into the PDF as an XObject carrying its own pixel size. That makes the
// signature checkable without decoding the page: a document that carries it contains
// an image object with the signature file's exact width x height. The logo is used
// as a control, so a test that "finds nothing" can never be mistaken for one that
// cannot see images at all.

import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { renderToBuffer } from '@react-pdf/renderer';
import { buildDocumentPdfElement } from '../src/pdf/documentTemplate.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const asset = (name) => fs.readFileSync(path.join(here, '../src/assets', name));

const pngSize = (buf) => ({ width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) });
const SIGNATURE = pngSize(asset('signature.png'));
const LOGO = pngSize(asset('logo-document.png'));

// How many image objects in the PDF have exactly this pixel size. A PNG with
// transparency is written as two objects (the colour image and its soft mask), so a
// single placement counts as 2.
const imageObjects = (pdf, { width, height }) => {
  const text = pdf.toString('latin1');
  const dictionaries = text.match(/<<[^>]*\/Subtype\s*\/Image[^>]*>>/g) || [];
  return dictionaries.filter((d) => new RegExp(`/Width\\s+${width}\\b`).test(d) && new RegExp(`/Height\\s+${height}\\b`).test(d)).length;
};

// How many times the document actually DRAWS an image (`/I1 Do` in a page's content
// stream). react-pdf embeds an identical image once and references it repeatedly, so
// counting image objects cannot see a signature that is drawn twice — this can.
const imagesDrawn = (pdf) => {
  const text = pdf.toString('latin1');
  let drawn = 0;
  for (const match of text.matchAll(/stream\r?\n/g)) {
    const start = match.index + match[0].length;
    const end = text.indexOf('endstream', start);
    try {
      const content = zlib.inflateSync(pdf.subarray(start, end)).toString('latin1');
      drawn += (content.match(/\/\w+\s+Do\b/g) || []).length;
    } catch {
      // not a Flate stream (or not a page's content) — nothing to count
    }
  }
  return drawn;
};

const lineItems = (n) =>
  Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    description: `Sliding window, 2-panel, black finish — item ${i + 1}`,
    quantity: 3.6,
    unit: 'sqm',
    unit_price_kes: 13500,
    line_total_kes: 48600
  }));

const render = (type, items = 2) =>
  renderToBuffer(
    buildDocumentPdfElement({
      document: { type, number: `${type}-2501`, issued_at: '2026-09-21T00:00:00Z', grand_total_kes: 48600 * items, notes: null },
      lineItems: lineItems(items),
      recipient: { name: 'Sample Client', phone: '+254700000000', email: 'client@example.com' }
    })
  );

describe('signature.png (the asset)', () => {
  const file = asset('signature.png');

  it('is a real PNG with an alpha channel — a transparent background, not a photo of paper', () => {
    expect(file.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(file[25]).toBe(6); // colour type 6 = RGBA
  });

  it('is big enough to stay sharp when printed, and small enough not to bloat every emailed PDF', () => {
    expect(SIGNATURE.width).toBeGreaterThanOrEqual(400);
    expect(SIGNATURE.height).toBeGreaterThanOrEqual(250);
    expect(file.length).toBeLessThan(150 * 1024);
  });

  it('has a plausible aspect ratio for a signature (wider than tall, not a thin sliver)', () => {
    const ratio = SIGNATURE.width / SIGNATURE.height;
    expect(ratio).toBeGreaterThan(0.8);
    expect(ratio).toBeLessThan(4);
  });
});

describe('documents carry the signature', () => {
  it.each(['quotation', 'invoice', 'receipt'])('a %s contains the signature image (and the logo, as the control)', async (type) => {
    const pdf = await render(type);
    expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
    expect(imageObjects(pdf, LOGO)).toBeGreaterThan(0); // the control: images ARE detectable
    expect(imageObjects(pdf, SIGNATURE)).toBeGreaterThan(0);
    expect(imagesDrawn(pdf)).toBe(2); // the logo once + the signature once
  });

  it('draws it exactly once on a long document that runs to a second page', async () => {
    const pdf = await render('quotation', 22);
    const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g) || []).length;
    expect(pages).toBe(2);
    expect(imageObjects(pdf, SIGNATURE)).toBeGreaterThan(0);
    expect(imagesDrawn(pdf)).toBe(2); // logo on the first page, signature with the footer
  });
});
