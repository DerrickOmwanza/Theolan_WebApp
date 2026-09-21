import CATALOGUE_IMAGES from "../data/catalogueImages.js";
import { getGalleryImageSrc } from "./galleryMedia.js";

/**
 * Display URL for a product photo (audit #125, #126).
 *
 * - A bundled photo is swapped for its optimised WebP copy.
 * - A Cloudinary upload is requested at display size (see getGalleryImageSrc).
 * - Anything else — a placeholder, an empty value — is returned unchanged, so
 *   this is always safe to wrap around an image_url.
 *
 * `width` only affects Cloudinary uploads (bundled copies come in one size, ~50 KB).
 * Use a small one for thumbnails; leave 800 where the picture is large, so the
 * same URL is shared with the public pages and served from cache.
 *
 * DISPLAY ONLY: never feed the result back into a form or the API.
 */
export default function catalogueImage(url, width = 800) {
  return (url && CATALOGUE_IMAGES[url]) || getGalleryImageSrc(url, width);
}
