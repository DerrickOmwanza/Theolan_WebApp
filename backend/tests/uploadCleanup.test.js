// Uploaded temp files must not outlive the request (audit #130).
//
// multer writes every upload to backend/uploads/ BEFORE a controller runs. Each
// controller used to be responsible for deleting the file, but only from the
// point where its own try/finally began — so any early exit (invalid form,
// product not found, the featured cap, an unexpected crash) left the file on
// the server's disk for good, up to 50 MB for a video. The upload middleware now
// removes it when the response ends, whatever the outcome.
//
// These tests drive the REAL multer middleware and the REAL controllers over
// real HTTP (supertest). Only the database and Cloudinary are faked, and the
// assertion is on what is actually left in backend/uploads/.

import fs from 'fs';
import path from 'path';
import express from 'express';
import request from 'supertest';
import { jest } from '@jest/globals';

// The database must never be reached: every model/service call the controllers
// make here is stubbed below.
const fakeDb = () => {
  throw new Error('the database must not be used in this test');
};
fakeDb.raw = (sql) => sql;
jest.unstable_mockModule('../src/config/database.js', () => ({ db: fakeDb, default: fakeDb }));

// Cloudinary: record each call, and whether the temp file was still on disk when
// it was called AND after a short wait — a real upload takes seconds while the
// file is being read, so cleanup must never happen before the controller is done.
const cloudinaryCalls = [];
jest.unstable_mockModule('../src/services/cloudinary.js', () => ({
  uploadImage: async (filePath) => {
    const call = { filePath, fileExistedAtCall: fs.existsSync(filePath) };
    cloudinaryCalls.push(call);
    await new Promise((r) => setTimeout(r, 40));
    call.fileExistedAfterWait = fs.existsSync(filePath);
    return { success: true, url: 'https://res.cloudinary.com/x/image/upload/v1/uploaded.jpg' };
  },
  uploadVideo: async () => ({ success: true, url: 'https://res.cloudinary.com/x/video/upload/v1/uploaded.mp4' }),
  // cloudinaryAssets.js imports the SDK object itself; nothing here deletes.
  default: { uploader: { destroy: async () => ({ result: 'ok' }) } }
}));

const { uploadSingleFile } = await import('../src/middlewares/uploadMiddleware.js');
const { default: ProductController } = await import('../src/controllers/productController.js');
const { default: ProductModel } = await import('../src/models/productModel.js');
const { ProductService } = await import('../src/services/productService.js');
const { default: logger } = await import('../src/middlewares/logger.js');

logger.silent = true;

// --- A minimal app: the real upload middleware + the real handlers -----------
// (Authentication is skipped; it runs before multer in the real routes anyway.)
const app = express();
app.use(express.json());
app.use((req, res, next) => {
  req.user = { id: 'admin-1' };
  next();
});
app.post('/products', uploadSingleFile, ProductController.createProduct);
app.patch('/products/:id', uploadSingleFile, ProductController.updateProduct);
app.post('/gallery', uploadSingleFile, ProductController.uploadGalleryPhoto);
app.post('/crash', uploadSingleFile, () => {
  throw new Error('unexpected crash');
});
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  res.status(err.statusCode || 500).json({ message: err.message });
});

// --- What is left in uploads/ ------------------------------------------------
const uploadsDir = path.join(process.cwd(), 'uploads');
const tempNames = () => fs.readdirSync(uploadsDir).filter((n) => /^image-\d+-\d+\.\w+$/.test(n));
let baseline;

// The middleware cleans up on the response's 'close' event, which can land a
// moment after the client has its reply, so poll briefly before judging.
const leftover = async () => {
  for (let i = 0; i < 80; i++) {
    const extra = tempNames().filter((n) => !baseline.has(n));
    if (extra.length === 0) return [];
    await new Promise((r) => setTimeout(r, 25));
  }
  return tempNames().filter((n) => !baseline.has(n));
};

const withImage = (req) =>
  req.attach('image', Buffer.from('not really a jpeg'), { filename: 'photo.jpg', contentType: 'image/jpeg' });

const ORIGINALS = [];
const stub = (target, name, fn) => {
  ORIGINALS.push([target, name, target[name]]);
  target[name] = fn;
};

beforeEach(() => {
  baseline = new Set(tempNames());
});

afterEach(() => {
  while (ORIGINALS.length) {
    const [target, name, original] = ORIGINALS.pop();
    target[name] = original;
  }
  cloudinaryCalls.length = 0;
  // Leave the folder as we found it even if a test failed.
  for (const n of tempNames().filter((n) => !baseline.has(n))) {
    fs.rmSync(path.join(uploadsDir, n), { force: true });
  }
});

describe('a refused upload leaves no temp file behind', () => {
  it('createProduct: invalid form fields', async () => {
    const res = await withImage(request(app).post('/products').field('category', 'windows'));
    // no name, finish or price → rejected by validation
    expect(res.status).toBe(400);
    expect(await leftover()).toEqual([]);
  });

  it('updateProduct: product does not exist', async () => {
    stub(ProductModel, 'findProductById', async () => undefined);
    const res = await withImage(request(app).patch('/products/missing').field('name', 'Renamed'));
    expect(res.status).toBe(404);
    expect(await leftover()).toEqual([]);
  });

  it('updateProduct: invalid form fields', async () => {
    stub(ProductModel, 'findProductById', async () => ({ id: 'p1', image_url: null }));
    const res = await withImage(request(app).patch('/products/p1').field('category', 'not-a-category'));
    expect(res.status).toBe(400);
    expect(await leftover()).toEqual([]);
  });

  it('gallery upload: featured cap reached — and nothing is sent to Cloudinary', async () => {
    stub(ProductModel, 'countFeaturedGalleryPhotos', async () => 6);
    const res = await withImage(
      request(app).post('/gallery').field('category', 'doors').field('published', 'true').field('featured', 'true')
    );
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/only 6 projects can be featured/i);
    expect(cloudinaryCalls).toHaveLength(0);
    expect(await leftover()).toEqual([]);
  });

  it('gallery upload: invalid form fields', async () => {
    const res = await withImage(request(app).post('/gallery').field('category', 'not-a-category'));
    expect(res.status).toBe(400);
    expect(await leftover()).toEqual([]);
  });

  it('any handler: an unexpected crash after multer has saved the file', async () => {
    const res = await withImage(request(app).post('/crash'));
    expect(res.status).toBe(500);
    expect(await leftover()).toEqual([]);
  });
});

describe('a successful upload', () => {
  it('still works: the file is on disk when Cloudinary is called, and gone afterwards', async () => {
    stub(ProductService, 'createProduct', async (data) => ({
      product: { id: 'p1', image_url: data.image_url },
      rate: {
        id: 'r1',
        base_rate_per_sqm_kes: '1000',
        double_glazing_multiplier: '1.2',
        finish_multiplier: '1',
        effective_from: new Date()
      }
    }));

    const res = await withImage(
      request(app)
        .post('/products')
        .field('name', 'Test window')
        .field('category', 'windows')
        .field('finish', 'silver')
        .field('base_price_per_sqm_kes', '1000')
    );

    expect(res.status).toBe(201);
    expect(res.body.data.product.image_url).toBe('https://res.cloudinary.com/x/image/upload/v1/uploaded.jpg');
    expect(cloudinaryCalls).toHaveLength(1);
    expect(cloudinaryCalls[0].fileExistedAtCall).toBe(true); // not deleted too early
    expect(cloudinaryCalls[0].fileExistedAfterWait).toBe(true); // still readable mid-upload
    expect(await leftover()).toEqual([]);
  });

  it('a request with no file at all is unaffected', async () => {
    const res = await request(app).post('/products').send({ category: 'windows' });
    expect(res.status).toBe(400); // rejected by validation, as before
    expect(cloudinaryCalls).toHaveLength(0);
  });
});
