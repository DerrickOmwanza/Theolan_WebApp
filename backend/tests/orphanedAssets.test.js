// Cloudinary assets must not be left behind with nothing pointing at them (audit #131).
//
// Three ways an asset used to be stranded, all covered here:
//   1. an upload succeeded but saving the row failed  → the new asset is now removed;
//   2. a row was deleted, or its image replaced       → the old asset is now removed
//      (videos included, and pasted-URL replacements too), unless another row still
//      uses the same asset;
//   3. deleting silently did nothing                  → the helper now reports the truth
//      (its own tests are in cloudinaryAssets.test.js).
//
// The controller tests run the REAL multer middleware and controllers over HTTP;
// the database and Cloudinary are faked. What is asserted is which assets Cloudinary
// was asked to destroy — and, just as important, which it was NOT.

import express from 'express';
import request from 'supertest';
import { jest } from '@jest/globals';

// --- Fake database: records where-clauses; `first()` resolves a canned count ---
let nextCount = '0';
const builders = [];
const makeBuilder = (table) => {
  const calls = [];
  const builder = new Proxy(
    { table, calls },
    {
      get(target, prop) {
        if (prop === 'table' || prop === 'calls') return target[prop];
        if (prop === 'then') return undefined;
        return (...args) => {
          calls.push({ method: prop, args });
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
jest.unstable_mockModule('../src/config/database.js', () => ({ db: fakeDb, default: fakeDb }));

// --- Fake Cloudinary: uploads succeed with a configurable URL; destroys are recorded ---
const CLOUD = 'dutrcfqnq';
const cdn = `https://res.cloudinary.com/${CLOUD}`;
let nextImageUrl = `${cdn}/image/upload/v1/theolan/products/new-asset.jpg`;
let nextVideoUrl = `${cdn}/video/upload/v1/theolan/gallery/new-clip.mp4`;
const destroyCalls = [];
jest.unstable_mockModule('../src/services/cloudinary.js', () => ({
  uploadImage: async () => ({ success: true, url: nextImageUrl }),
  uploadVideo: async () => ({ success: true, url: nextVideoUrl }),
  default: {
    uploader: {
      destroy: async (publicId, options) => {
        destroyCalls.push([publicId, options]);
        return { result: 'ok' };
      }
    }
  }
}));

const { uploadSingleFile } = await import('../src/middlewares/uploadMiddleware.js');
const { default: ProductController } = await import('../src/controllers/productController.js');
const { default: ProductModel } = await import('../src/models/productModel.js');
const { ProductService } = await import('../src/services/productService.js');
const { default: logger } = await import('../src/middlewares/logger.js');
logger.silent = true;

beforeAll(() => {
  process.env.CLOUDINARY_NAME = CLOUD;
});

// --- Stubbing helpers -------------------------------------------------------
const ORIGINALS = [];
const stub = (target, name, fn) => {
  ORIGINALS.push([target, name, target[name]]);
  target[name] = fn;
};
const recorder = (result) => {
  const fn = async (...args) => {
    fn.calls.push(args);
    return typeof result === 'function' ? result(...args) : result;
  };
  fn.calls = [];
  return fn;
};
afterEach(() => {
  while (ORIGINALS.length) {
    const [target, name, original] = ORIGINALS.pop();
    target[name] = original;
  }
  destroyCalls.length = 0;
  builders.length = 0;
  nextCount = '0';
  nextImageUrl = `${cdn}/image/upload/v1/theolan/products/new-asset.jpg`;
  nextVideoUrl = `${cdn}/video/upload/v1/theolan/gallery/new-clip.mp4`;
});

// releaseImage is deliberately not awaited by request handlers, so wait for it.
const eventually = async (predicate, ms = 1000) => {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (predicate()) return true;
    await new Promise((r) => setTimeout(r, 10));
  }
  return predicate();
};
const settle = () => new Promise((r) => setTimeout(r, 60)); // time for something NOT to happen

// --- App: real multer + real controllers (auth skipped, it runs before multer) ---
const app = express();
app.use(express.json());
app.use((req, res, next) => {
  req.user = { id: 'admin-1' };
  next();
});
app.post('/products', uploadSingleFile, ProductController.createProduct);
app.patch('/products/:id', uploadSingleFile, ProductController.updateProduct);
app.post('/gallery', uploadSingleFile, ProductController.uploadGalleryPhoto);
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  res.status(err.statusCode || 500).json({ message: err.message });
});

const withImage = (req) =>
  req.attach('image', Buffer.from('not really an image'), { filename: 'photo.jpg', contentType: 'image/jpeg' });
const withVideo = (req) =>
  req.attach('image', Buffer.from('not really a video'), { filename: 'clip.mp4', contentType: 'video/mp4' });

const validProduct = (req) =>
  req.field('name', 'Test window').field('category', 'windows').field('finish', 'silver').field('base_price_per_sqm_kes', '1000');

const OLD_URL = `${cdn}/image/upload/v1/theolan/products/old-asset.jpg`;

// ============================================================================
describe('an upload whose row cannot be saved is removed again', () => {
  it('createProduct: the new image is destroyed when the product cannot be created', async () => {
    stub(ProductService, 'createProduct', async () => {
      throw new Error('database is down');
    });
    const res = await validProduct(withImage(request(app).post('/products')));

    expect(res.status).toBe(500);
    expect(destroyCalls).toEqual([['theolan/products/new-asset', { resource_type: 'image', invalidate: true }]]);
  });

  it('createProduct: nothing is destroyed when it succeeds', async () => {
    stub(ProductService, 'createProduct', async (data) => ({
      product: { id: 'p1', image_url: data.image_url },
      rate: { id: 'r1', base_rate_per_sqm_kes: '1', double_glazing_multiplier: '1', finish_multiplier: '1', effective_from: new Date() }
    }));
    const res = await validProduct(withImage(request(app).post('/products')));

    expect(res.status).toBe(201);
    await settle();
    expect(destroyCalls).toHaveLength(0);
  });

  it('createProduct: a PASTED url is never destroyed, even if the save fails — the admin did not upload it', async () => {
    stub(ProductService, 'createProduct', async () => {
      throw new Error('database is down');
    });
    const res = await validProduct(request(app).post('/products')).field('image_url', OLD_URL);

    expect(res.status).toBe(500);
    await settle();
    expect(destroyCalls).toHaveLength(0);
  });

  it('updateProduct: the new image is destroyed when the update fails, and the old one is kept', async () => {
    const release = recorder({ released: true });
    stub(ProductModel, 'findProductById', async () => ({ id: 'p1', image_url: OLD_URL }));
    stub(ProductService, 'updateProduct', async () => {
      throw new Error('database is down');
    });
    stub(ProductService, 'releaseImage', release);

    const res = await withImage(request(app).patch('/products/p1')).field('name', 'Renamed');

    expect(res.status).toBe(500);
    expect(destroyCalls).toEqual([['theolan/products/new-asset', { resource_type: 'image', invalidate: true }]]);
    expect(release.calls).toHaveLength(0); // the old image is still in use — the update never happened
  });

  it('gallery upload: a VIDEO is destroyed as a video when the photo cannot be saved', async () => {
    stub(ProductService, 'uploadGalleryPhoto', async () => {
      throw new Error('database is down');
    });
    const res = await withVideo(request(app).post('/gallery')).field('category', 'doors');

    expect(res.status).toBe(500);
    expect(destroyCalls).toEqual([['theolan/gallery/new-clip', { resource_type: 'video', invalidate: true }]]);
  });

  it('gallery upload: a pasted url is never destroyed when the save fails', async () => {
    stub(ProductService, 'uploadGalleryPhoto', async () => {
      throw new Error('database is down');
    });
    const res = await request(app).post('/gallery').send({ category: 'doors', image_url: `${cdn}/image/upload/v1/theolan/gallery/pasted.jpg` });

    expect(res.status).toBe(500);
    await settle();
    expect(destroyCalls).toHaveLength(0);
  });
});

describe('updateProduct releases the previous image once it has been replaced', () => {
  const okUpdate = () => stub(ProductService, 'updateProduct', async (id, data) => ({ id, ...data }));

  it('after a new file replaces it', async () => {
    const release = recorder({ released: true });
    stub(ProductModel, 'findProductById', async () => ({ id: 'p1', image_url: OLD_URL }));
    okUpdate();
    stub(ProductService, 'releaseImage', release);

    const res = await withImage(request(app).patch('/products/p1')).field('name', 'Renamed');

    expect(res.status).toBe(200);
    expect(release.calls).toEqual([[OLD_URL, { productId: 'p1', source: 'product-image-replaced' }]]);
  });

  it('after a different URL is PASTED — previously only file uploads released the old image', async () => {
    const release = recorder({ released: true });
    stub(ProductModel, 'findProductById', async () => ({ id: 'p1', image_url: OLD_URL }));
    okUpdate();
    stub(ProductService, 'releaseImage', release);

    const res = await request(app).patch('/products/p1').send({ image_url: `${cdn}/image/upload/v1/theolan/products/other.jpg` });

    expect(res.status).toBe(200);
    expect(release.calls.map((c) => c[0])).toEqual([OLD_URL]);
  });

  it('not when the image is unchanged (the edit form re-sends the current url)', async () => {
    const release = recorder({ released: true });
    stub(ProductModel, 'findProductById', async () => ({ id: 'p1', image_url: OLD_URL }));
    okUpdate();
    stub(ProductService, 'releaseImage', release);

    const res = await request(app).patch('/products/p1').send({ name: 'Renamed', image_url: OLD_URL });

    expect(res.status).toBe(200);
    expect(release.calls).toHaveLength(0);
  });

  it('not when the update does not touch the image', async () => {
    const release = recorder({ released: true });
    stub(ProductModel, 'findProductById', async () => ({ id: 'p1', image_url: OLD_URL }));
    okUpdate();
    stub(ProductService, 'releaseImage', release);

    await request(app).patch('/products/p1').send({ name: 'Renamed' });
    expect(release.calls).toHaveLength(0);
  });
});

// ============================================================================
describe('deleting a row frees its Cloudinary asset', () => {
  const galleryRow = (image_url) => ({ id: 'g1', image_url });

  it('gallery photo: an image', async () => {
    stub(ProductModel, 'findGalleryPhotoById', async () => galleryRow(`${cdn}/image/upload/v1/theolan/gallery/a.jpg`));
    stub(ProductModel, 'deleteGalleryPhoto', async () => galleryRow(''));
    stub(ProductModel, 'countImageReferences', async () => 0);

    await ProductService.deleteGalleryPhoto('g1');

    expect(await eventually(() => destroyCalls.length === 1)).toBe(true);
    expect(destroyCalls[0]).toEqual(['theolan/gallery/a', { resource_type: 'image', invalidate: true }]);
  });

  it('gallery photo: a VIDEO is destroyed as a video (it never was before — the largest storage cost)', async () => {
    stub(ProductModel, 'findGalleryPhotoById', async () => galleryRow(`${cdn}/video/upload/v1/theolan/gallery/clip.mp4`));
    stub(ProductModel, 'deleteGalleryPhoto', async () => galleryRow(''));
    stub(ProductModel, 'countImageReferences', async () => 0);

    await ProductService.deleteGalleryPhoto('g1');

    expect(await eventually(() => destroyCalls.length === 1)).toBe(true);
    expect(destroyCalls[0]).toEqual(['theolan/gallery/clip', { resource_type: 'video', invalidate: true }]);
  });

  it('gallery photo: the asset is KEPT when another row still uses it', async () => {
    stub(ProductModel, 'findGalleryPhotoById', async () => galleryRow(`${cdn}/image/upload/v1/theolan/gallery/shared.jpg`));
    stub(ProductModel, 'deleteGalleryPhoto', async () => galleryRow(''));
    stub(ProductModel, 'countImageReferences', async () => 1);

    await ProductService.deleteGalleryPhoto('g1');
    await settle();

    expect(destroyCalls).toHaveLength(0);
  });

  it('gallery photo: a local /media path never reaches Cloudinary (nor the reference count)', async () => {
    const count = recorder(0);
    stub(ProductModel, 'findGalleryPhotoById', async () => galleryRow('/media/catalogue/x.webp'));
    stub(ProductModel, 'deleteGalleryPhoto', async () => galleryRow(''));
    stub(ProductModel, 'countImageReferences', count);

    await ProductService.deleteGalleryPhoto('g1');
    await settle();

    expect(destroyCalls).toHaveLength(0);
    expect(count.calls).toHaveLength(0);
  });

  it('product: its image is destroyed', async () => {
    stub(ProductModel, 'findProductById', async () => ({ id: 'p1', image_url: OLD_URL }));
    stub(ProductModel, 'deleteProduct', async () => ({ id: 'p1' }));
    stub(ProductModel, 'countImageReferences', async () => 0);

    await ProductService.deleteProduct('p1');

    expect(await eventually(() => destroyCalls.length === 1)).toBe(true);
    expect(destroyCalls[0][0]).toBe('theolan/products/old-asset');
  });

  it('product: a bundled catalogue path is left alone', async () => {
    stub(ProductModel, 'findProductById', async () => ({ id: 'p1', image_url: '/media/product_page/x.png' }));
    stub(ProductModel, 'deleteProduct', async () => ({ id: 'p1' }));

    await ProductService.deleteProduct('p1');
    await settle();

    expect(destroyCalls).toHaveLength(0);
  });
});

describe('editing a gallery photo\'s image_url frees the old asset', () => {
  const OLD = `${cdn}/image/upload/v1/theolan/gallery/old.jpg`;
  const NEW = `${cdn}/image/upload/v1/theolan/gallery/new.jpg`;

  it('when the url changes', async () => {
    stub(ProductModel, 'findGalleryPhotoById', async () => ({ id: 'g1', image_url: OLD }));
    stub(ProductModel, 'updateGalleryPhoto', async (id, u) => ({ id, ...u }));
    stub(ProductModel, 'countImageReferences', async () => 0);

    await ProductService.updateGalleryPhoto('g1', { image_url: NEW });

    expect(await eventually(() => destroyCalls.length === 1)).toBe(true);
    expect(destroyCalls[0][0]).toBe('theolan/gallery/old');
  });

  it('not when the url is unchanged', async () => {
    stub(ProductModel, 'findGalleryPhotoById', async () => ({ id: 'g1', image_url: OLD }));
    stub(ProductModel, 'updateGalleryPhoto', async (id, u) => ({ id, ...u }));
    stub(ProductModel, 'countImageReferences', async () => 0);

    await ProductService.updateGalleryPhoto('g1', { image_url: OLD });
    await settle();

    expect(destroyCalls).toHaveLength(0);
  });

  it('and does not even look the old photo up when the edit has no image_url', async () => {
    const lookup = recorder({ id: 'g1', image_url: OLD });
    stub(ProductModel, 'findGalleryPhotoById', lookup);
    stub(ProductModel, 'updateGalleryPhoto', async (id, u) => ({ id, ...u }));

    await ProductService.updateGalleryPhoto('g1', { project_name: 'Renamed' });

    expect(lookup.calls).toHaveLength(0);
    expect(destroyCalls).toHaveLength(0);
  });
});

describe('ProductService.releaseImage', () => {
  it('never throws, even when the reference count fails', async () => {
    stub(ProductModel, 'countImageReferences', async () => {
      throw new Error('database is down');
    });
    const out = await ProductService.releaseImage(OLD_URL, {});
    expect(out).toEqual({ released: false, reason: 'error' });
    expect(destroyCalls).toHaveLength(0); // when unsure, keep the asset
  });

  it('reports why nothing was deleted', async () => {
    stub(ProductModel, 'countImageReferences', async () => 2);
    expect(await ProductService.releaseImage(OLD_URL, {})).toEqual({ released: false, reason: 'still-referenced' });
    expect(await ProductService.releaseImage('/media/x.webp', {})).toEqual({ released: false, reason: 'not-a-cloudinary-asset' });
  });
});

describe('ProductModel.countImageReferences', () => {
  it('matches the public_id literally (LIKE wildcards escaped) in BOTH tables and adds them up', async () => {
    nextCount = '2';
    const total = await ProductModel.countImageReferences('theolan/gallery/a_b%c');

    expect(total).toBe(4); // 2 products + 2 gallery photos
    const tables = builders.map((b) => b.table).sort();
    expect(tables).toEqual(['gallery_photos', 'products']);
    for (const b of builders) {
      const like = b.calls.find((c) => c.method === 'whereILike');
      expect(like.args).toEqual(['image_url', '%theolan/gallery/a\\_b\\%c%']);
    }
  });
});
