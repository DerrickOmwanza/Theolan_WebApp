/**
 * Gallery media helpers — images vs Cloudinary videos.
 *
 * Videos were often stored with media_type 'image' (legacy rows and URL-only
 * uploads). Detection must check the URL as well as the DB column. Cloudinary
 * video URLs may omit a file extension; /video/upload/ in the path is the
 * reliable signal.
 */

const VIDEO_EXT = /\.(mp4|webm|mov|avi|mkv)(\?|$)/i;
const CLOUDINARY_VIDEO = /\/video\/upload\//i;

export function isGalleryVideo(photo) {
  if (!photo) return false;
  if (photo.media_type === "video") return true;
  const url = photo.image_url || "";
  return VIDEO_EXT.test(url) || CLOUDINARY_VIDEO.test(url);
}

/**
 * Browser-friendly delivery URL. Cloudinary may store mov/other formats;
 * f_mp4,q_auto transcodes for HTML5 <video> playback.
 */
export function getGalleryVideoSrc(url) {
  if (!url) return url;
  if (url.includes("res.cloudinary.com") && CLOUDINARY_VIDEO.test(url)) {
    // Normalize the codec as well as the container. An .mp4 upload may contain
    // HEVC/H.265, which browsers commonly expose as a zero-duration video.
    if (!/\/video\/upload\/[^/]*(?:vc_h264|f_mp4)(?:[,/]|$)/.test(url)) {
      return url.replace(
        "/video/upload/",
        "/video/upload/vc_h264,ac_aac,f_mp4,q_auto/",
      );
    }
  }
  return url;
}

/**
 * Static first-frame thumbnail for grid tiles (avoids loading full video).
 */
export function getGalleryVideoPoster(url) {
  if (!url || !url.includes("res.cloudinary.com") || !CLOUDINARY_VIDEO.test(url)) {
    return undefined;
  }
  const posterUrl = url.includes("/so_0")
    ? url
    : url.replace(
        "/video/upload/",
        "/video/upload/so_0,w_400,h_300,c_fill,f_jpg/",
      );

  // Keep the poster as an image URL; retaining a .mp4 extension makes browsers
  // request video bytes through an <img> element and produces a blank tile.
  return posterUrl.replace(/\.(mp4|webm|mov|avi|mkv)(\?.*)?$/i, ".jpg$2");
}

const CLOUDINARY_IMAGE = /\/image\/upload\//i;
// A delivery transformation such as `w_800,c_fill` or `f_auto,q_auto` sitting
// straight after /upload/. A version segment (v1783555407) never matches.
const HAS_TRANSFORM = /\/image\/upload\/[a-z]{1,3}_[^/]+\//i;

/**
 * Display-size delivery URL for a Cloudinary IMAGE (audit #126).
 *
 * Uploads are stored at whatever size the admin's phone or camera produced —
 * often 3–8 MB — and were delivered as-is into slots a few hundred pixels wide.
 * This asks Cloudinary for a copy no wider than `width` (c_limit never
 * upscales), in the best format the browser supports (f_auto: WebP/AVIF) at
 * automatic quality. Cloudinary builds it once and caches it.
 *
 * DISPLAY ONLY. Never write the result back to the database or into an edit
 * form — those must keep the original URL. Anything that is not a plain
 * Cloudinary image URL (local paths, videos, URLs that already carry a
 * transformation) is returned unchanged, so it is always safe to wrap.
 *
 * @param {string} url
 * @param {number} width  widest size it will be shown at, in CSS px × ~2 for phones
 */
export function getGalleryImageSrc(url, width = 800) {
  if (!url || !url.includes("res.cloudinary.com")) return url;
  if (!CLOUDINARY_IMAGE.test(url) || HAS_TRANSFORM.test(url)) return url;
  return url.replace(
    "/image/upload/",
    `/image/upload/f_auto,q_auto,w_${width},c_limit/`,
  );
}
