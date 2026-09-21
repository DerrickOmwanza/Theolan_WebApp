// Which Cloudinary asset does a stored URL point at, and can we remove it? (audit #131)
//
// The old code sliced the URL by hand in three places. It ignored the resource
// type (so a gallery VIDEO was never actually deleted), derived the wrong id for
// URLs carrying a transformation or no version segment, and read Cloudinary's
// "not found" answer as success. These tests pin the shared helper that replaced
// it. Cloudinary itself is mocked; the real behaviour it models (video vs image
// namespaces, destroy answering "ok" / "not found") was confirmed against the live
// account.

import { jest } from '@jest/globals';

const destroyCalls = [];
let destroyImpl = async () => ({ result: 'ok' });
jest.unstable_mockModule('../src/services/cloudinary.js', () => ({
  default: {
    uploader: {
      destroy: async (...args) => {
        destroyCalls.push(args);
        return destroyImpl(...args);
      }
    }
  }
}));

const { parseCloudinaryUrl, deleteCloudinaryAsset, referencedAssetKeys, findOrphans, assetKey } = await import('../src/services/cloudinaryAssets.js');
const { default: logger } = await import('../src/middlewares/logger.js');
logger.silent = true;

const CLOUD = 'dutrcfqnq';
const base = `https://res.cloudinary.com/${CLOUD}`;

beforeAll(() => {
  process.env.CLOUDINARY_NAME = CLOUD;
});

afterEach(() => {
  destroyCalls.length = 0;
  destroyImpl = async () => ({ result: 'ok' });
});

describe('parseCloudinaryUrl', () => {
  it.each([
    // [description, url, resourceType, publicId]
    ['a normal upload', `${base}/image/upload/v1788364437/theolan/gallery/izpqboewq2twnw3yxyb5.jpg`, 'image', 'theolan/gallery/izpqboewq2twnw3yxyb5'],
    ['a legacy root-level asset', `${base}/image/upload/v1783555407/Image2_yhx6f1.jpg`, 'image', 'Image2_yhx6f1'],
    ['a video', `${base}/video/upload/v1789135875/theolan/gallery/odjxfbpypho2eiryl1zn.mp4`, 'video', 'theolan/gallery/odjxfbpypho2eiryl1zn'],
    ['a video URL with the delivery transformation the site requests', `${base}/video/upload/vc_h264,ac_aac,f_mp4,q_auto/v1789135875/theolan/gallery/odjx.mp4`, 'video', 'theolan/gallery/odjx'],
    ['an image URL with the resize transformation the site requests', `${base}/image/upload/f_auto,q_auto,w_800,c_limit/v1788364437/theolan/gallery/abc.jpg`, 'image', 'theolan/gallery/abc'],
    ['a URL with NO version segment', `${base}/image/upload/theolan/gallery/abc.jpg`, 'image', 'theolan/gallery/abc'],
    ['a URL with a transformation and NO version segment', `${base}/image/upload/w_800/theolan/gallery/abc.jpg`, 'image', 'theolan/gallery/abc'],
    ['a percent-encoded name', `${base}/image/upload/v1/theolan/gallery/My%20Photo.jpg`, 'image', 'theolan/gallery/My Photo'],
    ['a folder containing an underscore (not a transformation)', `${base}/image/upload/v1/olan_aluminium/products/abc.png`, 'image', 'olan_aluminium/products/abc'],
    ['a folder containing an underscore and NO version', `${base}/image/upload/olan_aluminium/products/abc.png`, 'image', 'olan_aluminium/products/abc'],
    ['a query string', `${base}/image/upload/v1/theolan/gallery/abc.jpg?_a=1`, 'image', 'theolan/gallery/abc'],
    ['an id that contains a dot before the extension', `${base}/image/upload/v1/theolan/gallery/v1.2-final.jpg`, 'image', 'theolan/gallery/v1.2-final'],
    ['an uppercase extension', `${base}/image/upload/v1/theolan/gallery/abc.JPG`, 'image', 'theolan/gallery/abc']
  ])('%s', (_label, url, resourceType, publicId) => {
    expect(parseCloudinaryUrl(url)).toEqual({ cloudName: CLOUD, resourceType, publicId });
  });

  it('leaves a raw asset\'s id untouched (no extension stripping)', () => {
    expect(parseCloudinaryUrl(`${base}/raw/upload/v1/olan_aluminium/documents/OQ-0001.pdf`)).toEqual({
      cloudName: CLOUD,
      resourceType: 'raw',
      publicId: 'olan_aluminium/documents/OQ-0001.pdf'
    });
  });

  it.each([
    ['a local bundled path', '/media/catalogue/x.webp'],
    ['another host', 'https://example.com/image/upload/v1/a.jpg'],
    ['a fetch-type delivery URL', `${base}/image/fetch/https://x.com/a.jpg`],
    ['a private delivery URL', `${base}/image/private/v1/a.jpg`],
    ['a malformed percent escape', `${base}/image/upload/v1/theolan/%E0%A4%A.jpg`],
    ['an empty string', ''],
    ['null', null],
    ['undefined', undefined],
    ['a number', 42]
  ])('returns null for %s', (_label, url) => {
    expect(parseCloudinaryUrl(url)).toBeNull();
  });
});

describe('deleteCloudinaryAsset', () => {
  it('deletes a VIDEO with resource_type "video" — the default (image) namespace would find nothing', async () => {
    const out = await deleteCloudinaryAsset(`${base}/video/upload/v1/theolan/gallery/clip.mp4`);
    expect(destroyCalls).toEqual([['theolan/gallery/clip', { resource_type: 'video', invalidate: true }]]);
    expect(out).toMatchObject({ deleted: true, result: 'ok', resourceType: 'video' });
  });

  it('deletes an image with resource_type "image" and purges the CDN copy', async () => {
    await deleteCloudinaryAsset(`${base}/image/upload/v1/theolan/gallery/a.jpg`);
    expect(destroyCalls[0][1]).toEqual({ resource_type: 'image', invalidate: true });
  });

  it('derives the right id from a transformed URL', async () => {
    await deleteCloudinaryAsset(`${base}/image/upload/f_auto,q_auto,w_800,c_limit/v1/theolan/gallery/a.jpg`);
    expect(destroyCalls[0][0]).toBe('theolan/gallery/a');
  });

  it('reports "not found" as NOT deleted, instead of pretending success', async () => {
    destroyImpl = async () => ({ result: 'not found' });
    const out = await deleteCloudinaryAsset(`${base}/image/upload/v1/theolan/gallery/a.jpg`);
    expect(out).toMatchObject({ deleted: false, result: 'not found' });
  });

  it('never throws when Cloudinary errors — the database work is already done', async () => {
    destroyImpl = async () => {
      throw new Error('network down');
    };
    const out = await deleteCloudinaryAsset(`${base}/image/upload/v1/theolan/gallery/a.jpg`);
    expect(out).toMatchObject({ deleted: false, result: 'error' });
  });

  it('does nothing for a URL that is not a Cloudinary asset', async () => {
    const out = await deleteCloudinaryAsset('/media/catalogue/x.webp');
    expect(destroyCalls).toHaveLength(0);
    expect(out).toEqual({ deleted: false, result: 'not-a-cloudinary-asset' });
  });

  it('refuses to delete from a different Cloudinary account', async () => {
    const out = await deleteCloudinaryAsset('https://res.cloudinary.com/someone-else/image/upload/v1/a.jpg');
    expect(destroyCalls).toHaveLength(0);
    expect(out.result).toBe('different-account');
  });
});

// ============================================================================
// Finding assets nothing points at

describe('referencedAssetKeys', () => {
  it('keys by resource type AND id, so an image never protects a video of the same name', () => {
    const keys = referencedAssetKeys([`${base}/image/upload/v1/theolan/gallery/a.jpg`]);
    expect(keys.has(assetKey('image', 'theolan/gallery/a'))).toBe(true);
    expect(keys.has(assetKey('video', 'theolan/gallery/a'))).toBe(false);
  });

  it('treats a transformed or unversioned URL as a reference to the same asset', () => {
    const keys = referencedAssetKeys([
      `${base}/image/upload/f_auto,q_auto,w_800,c_limit/v9/theolan/gallery/a.jpg`,
      `${base}/image/upload/theolan/gallery/b.jpg`
    ]);
    expect(keys.has(assetKey('image', 'theolan/gallery/a'))).toBe(true);
    expect(keys.has(assetKey('image', 'theolan/gallery/b'))).toBe(true);
  });

  it('counts a raw document as referenced with or without its extension', () => {
    const keys = referencedAssetKeys([`${base}/raw/upload/v1/olan_aluminium/documents/OQ-0001.pdf`]);
    expect(keys.has(assetKey('raw', 'olan_aluminium/documents/OQ-0001.pdf'))).toBe(true);
    expect(keys.has(assetKey('raw', 'olan_aluminium/documents/OQ-0001'))).toBe(true);

    const bare = referencedAssetKeys([`${base}/raw/upload/v1/olan_aluminium/documents/OQ-0002`]);
    expect(bare.has(assetKey('raw', 'olan_aluminium/documents/OQ-0002.pdf'))).toBe(true);
  });

  it('ignores local paths, other hosts, empty values and null', () => {
    expect(referencedAssetKeys(['/media/catalogue/x.webp', 'https://example.com/a.jpg', '', null, undefined]).size).toBe(0);
  });
});

describe('findOrphans', () => {
  const NOW = Date.parse('2026-09-22T12:00:00Z');
  const hoursAgo = (h) => new Date(NOW - h * 3600 * 1000).toISOString();
  const asset = (resource_type, public_id, created_at) => ({ resource_type, public_id, created_at });

  const referenced = referencedAssetKeys([
    `${base}/image/upload/v1/theolan/gallery/used.jpg`,
    `${base}/video/upload/v1/theolan/gallery/used-clip.mp4`
  ]);

  it('reports only what nothing refers to', () => {
    const found = findOrphans(
      [
        asset('image', 'theolan/gallery/used', hoursAgo(500)),
        asset('image', 'theolan/gallery/stray', hoursAgo(500)),
        asset('video', 'theolan/gallery/used-clip', hoursAgo(500)),
        asset('video', 'theolan/gallery/stray-clip', hoursAgo(500))
      ],
      referenced,
      { now: NOW }
    );
    expect(found.map((r) => r.public_id)).toEqual(['theolan/gallery/stray', 'theolan/gallery/stray-clip']);
  });

  it('never reports an asset younger than the minimum age — it may be an upload whose row is not saved yet', () => {
    const found = findOrphans(
      [asset('image', 'theolan/gallery/just-now', hoursAgo(0.1)), asset('image', 'theolan/gallery/old-stray', hoursAgo(3))],
      referenced,
      { now: NOW }
    );
    expect(found.map((r) => r.public_id)).toEqual(['theolan/gallery/old-stray']);
  });

  it('honours a custom minimum age', () => {
    const list = [asset('image', 'theolan/gallery/x', hoursAgo(3))];
    expect(findOrphans(list, referenced, { now: NOW, minAgeMs: 6 * 3600 * 1000 })).toHaveLength(0);
    expect(findOrphans(list, referenced, { now: NOW, minAgeMs: 1 * 3600 * 1000 })).toHaveLength(1);
  });

  it('does not guess when the creation time is missing or unreadable', () => {
    const found = findOrphans([asset('image', 'theolan/gallery/x', undefined), asset('image', 'theolan/gallery/y', 'not a date')], referenced, { now: NOW });
    expect(found).toHaveLength(0);
  });

  it('an image is not protected by a video with the same id (and vice versa)', () => {
    const found = findOrphans([asset('image', 'theolan/gallery/used-clip', hoursAgo(500))], referenced, { now: NOW });
    expect(found).toHaveLength(1);
  });
});
