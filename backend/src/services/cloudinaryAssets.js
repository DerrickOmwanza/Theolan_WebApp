import cloudinary from './cloudinary.js';
import logger from '../middlewares/logger.js';

/**
 * Working out which Cloudinary asset a stored URL points at, and removing it.
 *
 * The database only stores delivery URLs. Removing the asset needs its
 * public_id AND its resource type (image | video | raw) — Cloudinary keeps them in
 * separate namespaces, so `destroy(id)` with the default type finds nothing for a
 * video and reports "not found" while the file stays in storage forever.
 *
 * This replaces three copy-pasted URL-slicing blocks (gallery delete, product
 * delete, product image replace) that ignored the resource type, mis-derived the
 * id whenever a URL carried a transformation or no version segment, and treated
 * Cloudinary's "not found" answer as success. Audit #131.
 */

// https://res.cloudinary.com/<cloud>/<resource_type>/<delivery_type>/<path...>
const CLOUDINARY_URL = /^https?:\/\/res\.cloudinary\.com\/([^/]+)\/(image|video|raw)\/([^/]+)\/(.+)$/i;

// A transformation segment: comma-separated `<1-3 letters>_<value>` parts,
// e.g. `w_800`, `f_auto,q_auto,w_800,c_limit`, `vc_h264,ac_aac,f_mp4,q_auto`.
// A folder such as `olan_aluminium` does not match (its prefix is longer).
const TRANSFORMATION = /^[a-z]{1,3}_[^/,]+(,[a-z]{1,3}_[^/,]+)*$/i;

const VERSION = /^v\d+$/;

// Extensions Cloudinary appends to image/video delivery URLs.
const MEDIA_EXTENSION = /\.(jpe?g|png|webp|gif|avif|heic|heif|bmp|tiff?|svg|ico|mp4|mov|webm|avi|mkv|m4v|3gp|ogv|flv)$/i;

/**
 * @param {string} url  a value from products.image_url / gallery_photos.image_url / order_documents.pdf_url
 * @returns {{cloudName: string, resourceType: 'image'|'video'|'raw', publicId: string} | null}
 *   null when it is not a Cloudinary asset this app uploaded (local /media paths,
 *   other hosts, fetch/private/authenticated delivery types, garbage).
 */
export const parseCloudinaryUrl = (url) => {
  if (typeof url !== 'string' || !url) return null;

  const match = url.trim().replace(/[?#].*$/, '').match(CLOUDINARY_URL);
  if (!match) return null;

  const [, cloudName, resourceType, deliveryType, rest] = match;
  if (deliveryType !== 'upload') return null;

  const segments = rest.split('/');

  // Everything before the version segment is transformations; without a version,
  // skip leading transformation-looking segments.
  const versionIndex = segments.findIndex((s) => VERSION.test(s));
  let start;
  if (versionIndex !== -1) {
    start = versionIndex + 1;
  } else {
    start = 0;
    while (start < segments.length - 1 && TRANSFORMATION.test(segments[start])) start++;
  }

  let path = segments.slice(start).join('/');
  if (!path) return null;

  try {
    path = decodeURIComponent(path);
  } catch {
    return null; // malformed escape — do not guess
  }

  // Image and video ids are stored WITHOUT the delivery extension; a raw id is
  // whatever it was uploaded as, so it is left alone.
  const publicId = resourceType.toLowerCase() === 'raw' ? path : path.replace(MEDIA_EXTENSION, '');
  if (!publicId) return null;

  return { cloudName, resourceType: resourceType.toLowerCase(), publicId };
};

/**
 * Remove the Cloudinary asset a URL points at.
 *
 * Never throws — callers run this after the database work has already succeeded
 * and must not fail the request over storage housekeeping — but it reports the
 * TRUTH: `deleted` is true only when Cloudinary answered "ok". A "not found"
 * (already gone, or a wrong id) is logged as a warning, not as success.
 *
 * @returns {Promise<{deleted: boolean, result: string, resourceType?: string, publicId?: string}>}
 */
export const deleteCloudinaryAsset = async (url, context = {}) => {
  const parsed = parseCloudinaryUrl(url);
  if (!parsed) {
    return { deleted: false, result: 'not-a-cloudinary-asset' };
  }

  const { cloudName, resourceType, publicId } = parsed;

  // Only ever delete from the account this app is configured for.
  if (process.env.CLOUDINARY_NAME && cloudName !== process.env.CLOUDINARY_NAME) {
    logger.warn('Refusing to delete an asset from a different Cloudinary account', { ...context, publicId });
    return { deleted: false, result: 'different-account', resourceType, publicId };
  }

  try {
    const response = await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
      invalidate: true // also purge the CDN copy, or the file keeps being served for a while
    });
    const result = response?.result || 'unknown';

    if (result === 'ok') {
      logger.info('Deleted Cloudinary asset', { ...context, resourceType, publicId });
    } else {
      logger.warn('Cloudinary did not delete the asset', { ...context, resourceType, publicId, result });
    }
    return { deleted: result === 'ok', result, resourceType, publicId };
  } catch (error) {
    logger.warn('Cloudinary delete failed', { ...context, resourceType, publicId, error: error.message });
    return { deleted: false, result: 'error', resourceType, publicId };
  }
};

// ---------------------------------------------------------------------------
// Finding assets nothing points at (used by scripts/cloudinary-orphans.js)
// ---------------------------------------------------------------------------

/** Image, video and raw assets are separate namespaces, so the key includes the type. */
export const assetKey = (resourceType, publicId) => `${resourceType}:${publicId}`;

/**
 * The set of assets the database still refers to.
 *
 * For a raw asset (the emailed PDFs) the stored URL may or may not carry the
 * extension that Cloudinary counts as part of the id, so all three spellings are
 * treated as referenced — a false "referenced" only means an asset is kept.
 *
 * @param {Iterable<string|null>} urls  every image_url / pdf_url in the database
 */
export const referencedAssetKeys = (urls) => {
  const keys = new Set();
  for (const url of urls) {
    const parsed = parseCloudinaryUrl(url);
    if (!parsed) continue;
    const { resourceType, publicId } = parsed;
    keys.add(assetKey(resourceType, publicId));
    if (resourceType === 'raw') {
      const bare = publicId.replace(/\.[a-z0-9]{2,5}$/i, '');
      keys.add(assetKey('raw', bare));
      keys.add(assetKey('raw', `${bare}.pdf`));
    }
  }
  return keys;
};

/**
 * Cloudinary resources that no database row refers to.
 *
 * Assets younger than `minAgeMs` are never reported: an upload lands in Cloudinary
 * a moment BEFORE its row is saved, so a brand-new asset with no row yet is a
 * request in flight, not an orphan.
 *
 * @param {Array<{public_id: string, resource_type: string, created_at: string}>} resources
 * @param {Set<string>} referenced  from referencedAssetKeys()
 */
export const findOrphans = (resources, referenced, { minAgeMs = 60 * 60 * 1000, now = Date.now() } = {}) =>
  resources.filter((r) => {
    if (referenced.has(assetKey(r.resource_type, r.public_id))) return false;
    const created = Date.parse(r.created_at);
    return Number.isNaN(created) ? false : now - created >= minAgeMs; // unknown age → do not guess
  });
