import CATALOGUE_IMAGES from "../data/catalogueImages.js";

/**
 * Swap a bundled catalogue photo for its optimised copy (audit #125).
 *
 * Anything not in the map — a Cloudinary URL an admin uploaded, a placeholder,
 * an empty value — is returned unchanged, so this is always safe to wrap around
 * an image_url.
 */
export default function catalogueImage(url) {
  return (url && CATALOGUE_IMAGES[url]) || url;
}
