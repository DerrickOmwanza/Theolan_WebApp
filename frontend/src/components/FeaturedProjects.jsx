// Featured Projects Component
// 2x3 Grid layout. The admin ticks "Featured" on a gallery photo (audit #128);
// before that the flag did not exist and this showed the six newest photos.

import useFeaturedGallery, { FEATURED_LIMIT } from "../hooks/useFeaturedGallery.js";
import LoadingSpinner from "../components/LoadingSpinner.jsx";
import {
  isGalleryVideo,
  getGalleryVideoSrc,
  getGalleryVideoPoster,
  getGalleryImageSrc,
} from "../utils/galleryMedia.js";

// `onOpen(index)` lets the page open its lightbox over the featured photos.
export default function FeaturedProjects({ onOpen }) {
  const { data, isLoading } = useFeaturedGallery();

  const featuredPhotos = data?.data?.data || [];

  if (isLoading) {
    return (
      <section className="py-12 bg-charcoal-800 border-y border-charcoal-600">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-center py-12">
            <LoadingSpinner />
          </div>
        </div>
      </section>
    );
  }

  // Don't render if no featured photos from admin
  if (featuredPhotos.length === 0) {
    return null;
  }

  // Smart video detection — shared helper (URL + media_type)
  const isVideo = (photo) => isGalleryVideo(photo);

  return (
    <section className="py-12 bg-charcoal-800 border-y border-charcoal-600">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-10">
          <h2 className="text-3xl font-heading font-bold text-warmwhite mb-3">
            Featured Projects
          </h2>
          <p className="text-silver-400 max-w-2xl mx-auto">
            Showcasing our finest aluminium, glass and interior work
          </p>
        </div>

        {/* 2x3 Grid - Featured images controlled by admin */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {featuredPhotos.slice(0, FEATURED_LIMIT).map((photo, idx) => (
            <div
              key={photo.id}
              className={`rounded-xl overflow-hidden bg-charcoal-800 border border-charcoal-700 group ${
                onOpen ? "cursor-pointer hover:border-cobalt/50 transition-colors" : ""
              }`}
              {...(onOpen && {
                role: "button",
                tabIndex: 0,
                "aria-label": `View ${photo.project_name || "project"}`,
                onClick: () => onOpen(idx),
                onKeyDown: (e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onOpen(idx);
                  }
                },
              })}
            >
              <div className="relative w-full overflow-hidden">
                {photo.image_url ? (
                  isVideo(photo) ? (
                    <div className="relative w-full h-48">
                      {getGalleryVideoPoster(photo.image_url) ? (
                        <img
                          src={getGalleryVideoPoster(photo.image_url)}
                          alt={photo.project_name || "Project video"}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          loading="lazy"
                        />
                      ) : (
                        <video
                          src={getGalleryVideoSrc(photo.image_url)}
                          preload="metadata"
                          muted
                          playsInline
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      )}
                    </div>
                  ) : (
                    <img
                      src={getGalleryImageSrc(photo.image_url, 800)}
                      alt={photo.project_name || "Project photo"}
                      className="w-full h-48 object-cover group-hover:scale-105 transition-transform duration-500"
                      loading="lazy"
                    />
                  )
                ) : null}
                {/* Video badge */}
                {isVideo(photo) && (
                  <div className="absolute top-3 left-3 badge-cobalt text-xs capitalize backdrop-blur-sm">
                    Video
                  </div>
                )}
                {photo.category && !isVideo(photo) && (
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
                  <h3 className="text-warmwhite font-heading font-semibold text-base mb-1 line-clamp-1 capitalize">
                    {photo.category?.replace(/_/g, " ") || "Project"}
                  </h3>
                )}
                {photo.location ? (
                  <p className="text-silver-400 text-xs mb-2">
                    {photo.location}
                  </p>
                ) : (
                  <p className="text-silver-500 text-xs mb-2 italic">
                    {photo.finish
                      ? `${photo.finish} finish`
                      : "Completed project"}
                  </p>
                )}
                {photo.finish && (
                  <span className="badge-charcoal text-xs capitalize">
                    {photo.finish}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
