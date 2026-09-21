import {
  isGalleryVideo,
  getGalleryVideoSrc,
  getGalleryVideoPoster,
  getGalleryImageSrc,
} from "../utils/galleryMedia.js";

function PlayIcon() {
  return (
    <svg
      className="w-6 h-6 text-white ml-0.5"
      fill="currentColor"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

// ImageGalleryItem Component - Grid layout design
// Fixed height for consistent grid display

export default function ImageGalleryItem({ photo, onClick }) {
  const isVideo = isGalleryVideo(photo);
  const poster = isVideo ? getGalleryVideoPoster(photo.image_url) : null;

  return (
    <div
      className="rounded-xl overflow-hidden bg-charcoal-800 border border-charcoal-700 hover:border-cobalt/50 transition-all duration-300 cursor-pointer group"
      onClick={onClick}
    >
      <div className="relative w-full overflow-hidden">
        {photo.image_url ? (
          isVideo ? (
            <div className="relative w-full h-48 sm:h-56 bg-charcoal-700">
              {poster ? (
                <img
                  src={poster}
                  alt={photo.project_name || photo.description || "Project video"}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  loading="lazy"
                />
              ) : (
                <video
                  src={getGalleryVideoSrc(photo.image_url)}
                  preload="metadata"
                  muted
                  playsInline
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 pointer-events-none"
                />
              )}
              <div
                className="absolute inset-0 flex items-center justify-center bg-black/25 group-hover:bg-black/35 transition-colors"
                aria-hidden="true"
              >
                <div className="w-12 h-12 rounded-full bg-cobalt/90 flex items-center justify-center shadow-lg">
                  <PlayIcon />
                </div>
              </div>
            </div>
          ) : (
            <img
              src={getGalleryImageSrc(photo.image_url, 800)}
              alt={photo.project_name || photo.description || "Project photo"}
              className="w-full h-48 sm:h-56 object-cover group-hover:scale-105 transition-transform duration-500"
              loading="lazy"
            />
          )
        ) : (
          <div className="flex items-center justify-center h-48 sm:h-56 text-silver-600 bg-charcoal-700">
            No image
          </div>
        )}
        {/* Media type badge */}
        {isVideo && (
          <div className="absolute top-3 left-3 badge-cobalt text-xs capitalize backdrop-blur-sm">
            Video
          </div>
        )}
        {/* Image overlay with category */}
        {photo.category && !isVideo && (
          <div className="absolute top-3 right-3 badge-cobalt text-xs capitalize backdrop-blur-sm">
            {photo.category.replace(/_/g, " ")}
          </div>
        )}
      </div>
      <div className="p-4">
        {photo.project_name ? (
          <h3 className="text-warmwhite font-heading font-semibold text-base mb-1 line-clamp-1 group-hover:text-cobalt-300 transition-colors">
            {photo.project_name}
          </h3>
        ) : (
          <h3 className="text-warmwhite font-heading font-semibold text-base mb-1 line-clamp-1 capitalize group-hover:text-cobalt-300 transition-colors">
            {photo.category?.replace(/_/g, " ") || "Project"}
          </h3>
        )}
        {photo.location ? (
          <p className="text-silver-400 text-xs mb-2">{photo.location}</p>
        ) : (
          <p className="text-silver-500 text-xs mb-2 italic">
            {photo.finish ? `${photo.finish} finish` : "Completed project"}
          </p>
        )}
        {photo.finish && (
          <span className="badge-charcoal text-xs capitalize">
            {photo.finish}
          </span>
        )}
      </div>
    </div>
  );
}
