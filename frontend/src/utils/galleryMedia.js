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
