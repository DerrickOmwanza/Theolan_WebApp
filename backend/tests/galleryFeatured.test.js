// Featured gallery photos — the cap of 6 and the featured filter (audit #128).
//
// Background: the "Featured Projects" strip asked the API for `featured=true`
// but nothing implemented it, so it silently showed the newest six photos. The
// fix added a `featured` flag, a hard cap of 6, and a tri-state filter. These
// tests pin the rules that were easy to get wrong:
//
//   * the cap counts OTHER photos, so re-saving a featured photo never counts
//     against itself;
//   * the cap is only checked when something is being featured (never when
//     un-featuring or editing other fields);
//   * an upload over the cap is refused BEFORE anything is created;
//   * `featured=false` ("everything except the featured") must not be mistaken
//     for "no filter" — a falsiness check would break the gallery grid.
//
// No database: the service is exercised with ProductModel's methods stubbed,
// and the model is exercised with a fake query builder that records the
// `where` calls it receives. (Jest runs in ESM mode here, so `jest` comes from
// @jest/globals rather than being injected.)

import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { jest } from '@jest/globals';

// --- Fake knex --------------------------------------------------------------
// Every builder method returns the same recording proxy; `offset` and `first`
// are the terminals used by the queries under test and resolve to canned data.
const builders = [];
let nextCount = '0';

const makeBuilder = (table) => {
  const calls = [];
  const builder = new Proxy(
    { table, calls },
    {
      get(target, prop) {
        if (prop === 'table' || prop === 'calls') return target[prop];
        if (prop === 'then') return undefined; // a builder is not itself awaitable
        return (...args) => {
          calls.push({ method: prop, args });
          if (prop === 'offset') return Promise.resolve([]);
          if (prop === 'first') return Promise.resolve({ total: nextCount });
          return builder;
        };
      }
    }
  );
  builders.push(builder);
  return builder;
};

const fakeDb = (table) => makeBuilder(table);
fakeDb.raw = (sql) => sql;

jest.unstable_mockModule('../src/config/database.js', () => ({
  db: fakeDb,
  default: fakeDb
}));

// Cloudinary is never contacted: the controller tests only need to know whether
// an upload was ATTEMPTED.
const cloudinaryCalls = [];
jest.unstable_mockModule('../src/services/cloudinary.js', () => ({
  uploadImage: async (...args) => {
    cloudinaryCalls.push(['image', ...args]);
    return { success: true, url: 'https://res.cloudinary.com/x/image/upload/v1/uploaded.jpg' };
  },
  uploadVideo: async (...args) => {
    cloudinaryCalls.push(['video', ...args]);
    return { success: true, url: 'https://res.cloudinary.com/x/video/upload/v1/uploaded.mp4' };
  }
}));

// Imported AFTER the mocks are registered so they receive the fakes.
const { default: ProductController } = await import('../src/controllers/productController.js');
const { default: ProductModel } = await import('../src/models/productModel.js');
const { ProductService, MAX_FEATURED_GALLERY } = await import('../src/services/productService.js');
const { ValidationError } = await import('../src/middlewares/errorHandler.js');
const { default: logger } = await import('../src/middlewares/logger.js');

logger.silent = true;

const whereCalls = (builder) => builder.calls.filter((c) => c.method === 'where').map((c) => c.args);
const featuredWheres = (builder) => whereCalls(builder).filter(([col]) => /featured$/.test(col));

// --- Model stubbing for the service tests -----------------------------------
const ORIGINALS = {};
const stubModel = (overrides) => {
  for (const [name, fn] of Object.entries(overrides)) {
    if (!(name in ORIGINALS)) ORIGINALS[name] = ProductModel[name];
    ProductModel[name] = fn;
  }
};
const restoreModel = () => {
  for (const [name, fn] of Object.entries(ORIGINALS)) ProductModel[name] = fn;
  for (const name of Object.keys(ORIGINALS)) delete ORIGINALS[name];
};

// A call recorder that returns `result`.
const recorder = (result) => {
  const fn = async (...args) => {
    fn.calls.push(args);
    return typeof result === 'function' ? result(...args) : result;
  };
  fn.calls = [];
  return fn;
};

const savedRow = (extra = {}) => ({
  id: 'photo-1',
  image_url: 'https://res.cloudinary.com/x/image/upload/v1/a.jpg',
  category: 'windows',
  finish: null,
  project_name: 'r1',
  location: null,
  description: null,
  published: true,
  featured: false,
  media_type: 'image',
  created_at: new Date(),
  ...extra
});

afterEach(() => {
  cloudinaryCalls.length = 0;
  restoreModel();
  builders.length = 0;
  nextCount = '0';
});

// ============================================================================

describe('MAX_FEATURED_GALLERY', () => {
  it('is 6', () => {
    expect(MAX_FEATURED_GALLERY).toBe(6);
  });

  // The strip shows FEATURED_LIMIT photos. If the backend allowed more, a
  // featured photo could be hidden from the strip AND from the grid (which
  // leaves featured photos out) — it would vanish from the page.
  it('matches the strip\'s FEATURED_LIMIT in the frontend', () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const hook = fs.readFileSync(
      path.join(here, '../../frontend/src/hooks/useFeaturedGallery.js'),
      'utf8'
    );
    const match = hook.match(/FEATURED_LIMIT\s*=\s*(\d+)/);
    expect(match).not.toBeNull();
    expect(Number(match[1])).toBe(MAX_FEATURED_GALLERY);
  });
});

describe('ProductService.assertFeaturedCapacity', () => {
  it('allows featuring when fewer than the maximum are featured', async () => {
    stubModel({ countFeaturedGalleryPhotos: recorder(MAX_FEATURED_GALLERY - 1) });
    await expect(ProductService.assertFeaturedCapacity()).resolves.toBeUndefined();
  });

  it('refuses with a ValidationError (400) at the maximum', async () => {
    stubModel({ countFeaturedGalleryPhotos: recorder(MAX_FEATURED_GALLERY) });
    const error = await ProductService.assertFeaturedCapacity().catch((e) => e);
    expect(error).toBeInstanceOf(ValidationError);
    expect(error.statusCode).toBe(400);
    expect(error.message).toMatch(/only 6 projects can be featured/i);
  });

  it('refuses above the maximum too (>=, not ===)', async () => {
    stubModel({ countFeaturedGalleryPhotos: recorder(MAX_FEATURED_GALLERY + 3) });
    await expect(ProductService.assertFeaturedCapacity()).rejects.toBeInstanceOf(ValidationError);
  });

  it('passes the photo being edited to the count, so it is excluded', async () => {
    const count = recorder(0);
    stubModel({ countFeaturedGalleryPhotos: count });
    await ProductService.assertFeaturedCapacity('photo-9');
    expect(count.calls).toEqual([['photo-9']]);
  });
});

describe('ProductService.updateGalleryPhoto', () => {
  it('rejects featuring a photo at the cap and writes nothing', async () => {
    const update = recorder(savedRow({ featured: true }));
    stubModel({
      countFeaturedGalleryPhotos: recorder(MAX_FEATURED_GALLERY),
      updateGalleryPhoto: update
    });
    await expect(
      ProductService.updateGalleryPhoto('photo-1', { featured: true })
    ).rejects.toBeInstanceOf(ValidationError);
    expect(update.calls).toHaveLength(0);
  });

  it('features a photo when there is room, excluding itself from the count', async () => {
    const count = recorder(MAX_FEATURED_GALLERY - 1);
    const update = recorder(savedRow({ featured: true }));
    stubModel({ countFeaturedGalleryPhotos: count, updateGalleryPhoto: update });

    const result = await ProductService.updateGalleryPhoto('photo-1', { featured: true });

    expect(count.calls).toEqual([['photo-1']]);
    expect(update.calls[0][1]).toMatchObject({ featured: true });
    expect(result.data.featured).toBe(true);
  });

  it('never checks the cap when un-featuring, even if the cap is full', async () => {
    const count = recorder(MAX_FEATURED_GALLERY);
    stubModel({
      countFeaturedGalleryPhotos: count,
      updateGalleryPhoto: recorder(savedRow({ featured: false }))
    });
    const result = await ProductService.updateGalleryPhoto('photo-1', { featured: false });
    expect(count.calls).toHaveLength(0);
    expect(result.data.featured).toBe(false);
  });

  it('never checks the cap when the edit does not touch `featured`', async () => {
    const count = recorder(MAX_FEATURED_GALLERY);
    stubModel({
      countFeaturedGalleryPhotos: count,
      updateGalleryPhoto: recorder(savedRow({ project_name: 'Renamed' }))
    });
    await ProductService.updateGalleryPhoto('photo-1', { project_name: 'Renamed' });
    expect(count.calls).toHaveLength(0);
  });
});

describe('ProductService.uploadGalleryPhoto', () => {
  const upload = (extra = {}) => ({
    image_url: 'https://res.cloudinary.com/x/image/upload/v1/new.jpg',
    category: 'doors',
    published: true,
    ...extra
  });

  it('rejects a featured upload at the cap and creates no record', async () => {
    const create = recorder(savedRow({ featured: true }));
    stubModel({
      countFeaturedGalleryPhotos: recorder(MAX_FEATURED_GALLERY),
      createGalleryPhoto: create
    });
    await expect(
      ProductService.uploadGalleryPhoto(upload({ featured: true }), 'admin-1')
    ).rejects.toBeInstanceOf(ValidationError);
    expect(create.calls).toHaveLength(0);
  });

  it('creates a featured upload when there is room', async () => {
    const create = recorder((row) => savedRow(row));
    stubModel({
      countFeaturedGalleryPhotos: recorder(MAX_FEATURED_GALLERY - 1),
      createGalleryPhoto: create
    });
    const result = await ProductService.uploadGalleryPhoto(upload({ featured: true }), 'admin-1');
    expect(create.calls[0][0].featured).toBe(true);
    expect(result.data.featured).toBe(true);
  });

  it('defaults to not featured, and does not check the cap, when the field is omitted', async () => {
    const count = recorder(MAX_FEATURED_GALLERY);
    const create = recorder((row) => savedRow(row));
    stubModel({ countFeaturedGalleryPhotos: count, createGalleryPhoto: create });
    await ProductService.uploadGalleryPhoto(upload(), 'admin-1');
    expect(create.calls[0][0].featured).toBe(false);
    expect(count.calls).toHaveLength(0);
  });
});

describe('ProductService.getGallery', () => {
  it.each([true, false, undefined])('passes featured=%s through to the model unchanged', async (featured) => {
    const find = recorder({ data: [savedRow({ featured: true })], total: 1 });
    stubModel({ findGalleryPhotos: find });

    const result = await ProductService.getGallery({ featured, limit: 6, offset: 0 });

    expect(find.calls[0][0].featured).toBe(featured);
    expect(result.data[0].featured).toBe(true); // the flag is exposed to the client
  });
});

describe('ProductModel.findGalleryPhotos — the featured filter is tri-state', () => {
  // The rows query and the count query must BOTH be filtered, or the
  // pagination total would disagree with the rows returned.
  const run = async (options) => {
    await ProductModel.findGalleryPhotos({ limit: 6, offset: 0, ...options });
    return builders.filter((b) => b.table === 'gallery_photos');
  };

  it('featured=true restricts both the rows and the count to featured photos', async () => {
    const [rows, count] = await run({ featured: true });
    expect(featuredWheres(rows)).toEqual([['gallery_photos.featured', true]]);
    expect(featuredWheres(count)).toEqual([['featured', true]]);
  });

  it('featured=false restricts to NOT featured — false is a real request, not "no filter"', async () => {
    const [rows, count] = await run({ featured: false });
    expect(featuredWheres(rows)).toEqual([['gallery_photos.featured', false]]);
    expect(featuredWheres(count)).toEqual([['featured', false]]);
  });

  it('omitting featured adds no featured condition at all', async () => {
    const [rows, count] = await run({});
    expect(featuredWheres(rows)).toHaveLength(0);
    expect(featuredWheres(count)).toHaveLength(0);
  });
});

describe('ProductModel.countFeaturedGalleryPhotos', () => {
  it('counts featured photos and returns a number', async () => {
    nextCount = '4';
    const total = await ProductModel.countFeaturedGalleryPhotos();
    expect(total).toBe(4);
    expect(builders[0].calls.some((c) => c.method === 'where' && c.args[0] === 'featured' && c.args[1] === true)).toBe(true);
  });

  it('excludes the given photo when an id is passed', async () => {
    await ProductModel.countFeaturedGalleryPhotos('photo-7');
    const exclusion = builders[0].calls.find((c) => c.method === 'whereNot');
    expect(exclusion.args).toEqual(['id', 'photo-7']);
  });

  it('does not exclude anything when no id is passed', async () => {
    await ProductModel.countFeaturedGalleryPhotos();
    expect(builders[0].calls.some((c) => c.method === 'whereNot')).toBe(false);
  });
});

// ============================================================================
// Controller: the parts of the change that live above the service.

// Runs an asyncHandler-wrapped controller and resolves with what it produced —
// either the error it passed to next(), or the JSON it sent.
const invoke = (handler, req) =>
  new Promise((resolve) => {
    const res = {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(body) {
        resolve({ statusCode: this.statusCode, body });
        return this;
      }
    };
    handler(req, res, (err) => resolve({ err }));
  });

// The temp file multer would have written for an uploaded image.
const makeTempUpload = () => {
  const filePath = path.join(os.tmpdir(), `featured-test-${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`);
  fs.writeFileSync(filePath, 'not really a jpeg');
  return { path: filePath, mimetype: 'image/jpeg', originalname: 'photo.jpg', size: 17 };
};

describe('ProductController.uploadGalleryPhoto — refusals happen before the upload', () => {
  const admin = { id: 'admin-1' };

  it('refuses a featured file upload at the cap: nothing sent to Cloudinary, temp file deleted', async () => {
    stubModel({ countFeaturedGalleryPhotos: recorder(MAX_FEATURED_GALLERY) });
    const file = makeTempUpload();

    // `featured` arrives as the STRING "true" — that is what FormData sends.
    const { err } = await invoke(ProductController.uploadGalleryPhoto, {
      body: { category: 'doors', published: 'true', featured: 'true' },
      file,
      user: admin
    });

    expect(err).toBeInstanceOf(ValidationError);
    expect(err.message).toMatch(/only 6 projects can be featured/i);
    expect(cloudinaryCalls).toHaveLength(0); // would be an orphaned upload
    expect(fs.existsSync(file.path)).toBe(false); // would be a leaked temp file
  });

  it('also deletes the temp file when the form fields are invalid', async () => {
    const file = makeTempUpload();

    const { err } = await invoke(ProductController.uploadGalleryPhoto, {
      body: { category: 'not-a-category' },
      file,
      user: admin
    });

    expect(err).toBeInstanceOf(ValidationError);
    expect(cloudinaryCalls).toHaveLength(0);
    expect(fs.existsSync(file.path)).toBe(false);
  });

  it('creates a featured photo from a pasted URL when there is room', async () => {
    const create = recorder((row) => savedRow(row));
    stubModel({
      countFeaturedGalleryPhotos: recorder(MAX_FEATURED_GALLERY - 1),
      createGalleryPhoto: create
    });

    const { statusCode, body } = await invoke(ProductController.uploadGalleryPhoto, {
      body: {
        image_url: 'https://res.cloudinary.com/x/image/upload/v1/pasted.jpg',
        category: 'doors',
        featured: true
      },
      user: admin
    });

    expect(statusCode).toBe(201);
    expect(create.calls[0][0].featured).toBe(true);
    expect(body.data.featured).toBe(true);
  });
});

describe('ProductController.updateGalleryPhoto — `featured` survives validation', () => {
  // validate() runs with stripUnknown: true, so a field missing from the Joi
  // schema is silently discarded and the API still answers 200 (audit #10, #40).
  it('passes `featured` through to the model and strips unknown fields', async () => {
    const update = recorder(savedRow({ featured: true }));
    stubModel({
      countFeaturedGalleryPhotos: recorder(0),
      updateGalleryPhoto: update
    });

    const { statusCode } = await invoke(ProductController.updateGalleryPhoto, {
      params: { id: 'photo-1' },
      body: { featured: true, not_a_real_field: 'x' }
    });

    expect(statusCode).toBe(200);
    expect(update.calls[0][1]).toEqual({ featured: true });
  });

  it('rejects a non-boolean `featured`', async () => {
    const { err } = await invoke(ProductController.updateGalleryPhoto, {
      params: { id: 'photo-1' },
      body: { featured: 'banana' }
    });
    expect(err).toBeInstanceOf(ValidationError);
  });
});
