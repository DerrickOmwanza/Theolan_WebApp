// A line item's Unit is a label, never a number (audit #133).
//
// The document template prints `quantity unit`. A number typed into the Unit box —
// as happened on a real quotation and invoice (quantity 1, unit "6") — therefore
// printed as "1 6", which looks like a bug but was a data-entry mistake the form
// allowed. The API now refuses a unit made only of digits/spaces/punctuation, and says
// what to do instead. Free text such as "sq ft" or "4 Meter Sqr" is still accepted:
// the client's real quotations mix units and the admin decides per line.

import { jest } from '@jest/globals';

const fakeDb = () => {
  throw new Error('the database must not be used in this test');
};
fakeDb.raw = (sql) => sql;
jest.unstable_mockModule('../src/config/database.js', () => ({ db: fakeDb, default: fakeDb }));
jest.unstable_mockModule('../src/services/cloudinary.js', () => ({
  uploadDocument: async () => ({ success: true, url: 'https://res.cloudinary.com/x/raw/upload/v1/doc' }),
  default: { uploader: { destroy: async () => ({ result: 'ok' }) } }
}));

const { default: DocumentController } = await import('../src/controllers/documentController.js');
const { default: DocumentService } = await import('../src/services/documentService.js');
const { ValidationError } = await import('../src/middlewares/errorHandler.js');
const { default: logger } = await import('../src/middlewares/logger.js');
logger.silent = true;

// Records what the controller hands to the service, so a rejected request is seen to
// write nothing and an accepted one is seen to pass the unit through untouched.
let saved;
const original = DocumentService.replaceLineItems;
beforeEach(() => {
  saved = [];
  DocumentService.replaceLineItems = async (orderId, items) => {
    saved.push({ orderId, items });
    return { success: true, data: items };
  };
});
afterAll(() => {
  DocumentService.replaceLineItems = original;
});

const save = (unit) =>
  new Promise((resolve) => {
    const item = { description: 'Supply and installation of a Side Hung window', quantity: 1, unit_price_kes: 60720 };
    if (unit !== undefined) item.unit = unit;
    const res = {
      status() {
        return this;
      },
      json(body) {
        resolve({ body });
      }
    };
    DocumentController.replaceLineItems({ params: { id: 'order-1' }, body: { items: [item] } }, res, (err) => resolve({ err }));
  });

describe('a number-only unit is refused', () => {
  it.each(['6', '9', '48', '6.5', '1,200', ' 12 ', '1 6', '.5'])('unit %j', async (unit) => {
    const { err } = await save(unit);
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.message).toMatch(/unit must be a label/i);
    expect(err.message).toMatch(/qty/i); // says where the number belongs
    expect(saved).toHaveLength(0); // and nothing was written
  });
});

describe('a real unit is accepted and passed through unchanged', () => {
  it.each(['sqm', 'm²', 'pcs', 'sq ft', 'ft', 'Meter Sqr', '4 Meter Sqr', 'no.'])('unit %j', async (unit) => {
    const { err } = await save(unit);
    expect(err).toBeUndefined();
    expect(saved[0].items[0].unit).toBe(unit);
  });

  it('a unit is optional: empty, blank, null and missing are all fine (a bare count)', async () => {
    for (const unit of ['', '   ', null, undefined]) {
      saved = [];
      const { err } = await save(unit);
      expect(err).toBeUndefined();
      expect(saved).toHaveLength(1);
    }
  });
});

describe('the other line-item rules are unchanged', () => {
  it('still rejects a zero quantity', async () => {
    const res = { status() { return this; }, json() {} };
    const err = await new Promise((resolve) => {
      DocumentController.replaceLineItems(
        { params: { id: 'order-1' }, body: { items: [{ description: 'x', quantity: 0, unit: 'sqm', unit_price_kes: 100 }] } },
        res,
        resolve
      );
    });
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.message).toMatch(/greater than zero/i);
  });
});
