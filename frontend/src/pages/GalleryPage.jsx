import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { productApi } from "../services/api.js";
import LoadingSpinner from "../components/LoadingSpinner.jsx";
import FeaturedProjects from "../components/FeaturedProjects.jsx";
import ImageGalleryItem from "../components/ImageGalleryItem.jsx";
import useFeaturedGallery, { FEATURED_LIMIT } from "../hooks/useFeaturedGallery.js";
import CustomSelect from "../components/CustomSelect.jsx";

// Filter options come from the shared taxonomy. This page previously offered
// "aluminium_fabrications" (a booking service type that matches no gallery
// photo) and only 5 of the 10 finishes.
import {
  CATEGORY_FILTER_OPTIONS as CATEGORIES,
  FINISH_FILTER_OPTIONS as FINISHES,
} from "../data/taxonomy.js";
import useDocumentTitle from "../hooks/useDocumentTitle.js";
import {
  isGalleryVideo,
  getGalleryVideoSrc,
  getGalleryImageSrc,
} from "../utils/galleryMedia.js";

// Note: LOCATIONS array reserved for future location-based filtering
// eslint-disable-next-line no-unused-vars
const _LOCATIONS = [
  "Nairobi Westlands",
  "Nairobi Kileleshwa",
  "Nairobi Muthaiga",
  "Nairobi Gigiri",
  "Nairobi Karen",
  "Nairobi Industrial Area",
  "Mombasa",
  "Kisumu",
];

/**
 * Generate local gallery data for development/fallback
 * Uses images from public/images folder (24 images with proper categorization)
 */
const generateLocalGalleryData = () => {
  // Categorization based on the analysis provided
  const imageData = [
    // Group 1: Windows (image_2, image_11, image_15)
    { id: 2, category: "windows", finish: "bronze" },
    { id: 11, category: "windows", finish: "silver" },
    { id: 15, category: "windows", finish: "bronze" },
    // Group 2: Doors (image_1, image_8, image_13)
    { id: 1, category: "doors", finish: "black" },
    { id: 8, category: "doors", finish: "silver" },
    { id: 13, category: "doors", finish: "silver" },
    // Group 3: Curtain Walls (image_3, image_12)
    { id: 3, category: "curtain_walls", finish: "black" },
    { id: 12, category: "curtain_walls", finish: "silver" },
    // Group 4: Partitions (image_4, image_6, image_14)
    { id: 4, category: "partitions", finish: "white" },
    { id: 6, category: "partitions", finish: "white" },
    { id: 14, category: "partitions", finish: "white" },
    // Group 5: Balustrades (image_7, image_9, image_10)
    { id: 7, category: "balustrades", finish: "black" },
    { id: 9, category: "balustrades", finish: "black" },
    { id: 10, category: "balustrades", finish: "black" },
    // Group 6: Shower Enclosures/Glazing (image_5)
    { id: 5, category: "shower_enclosures", finish: "silver" },
    // Group 7: Fabrication & Workshop (image_16-20)
    { id: 16, category: "partitions", finish: "mill" },
    { id: 17, category: "windows", finish: "mill" },
    { id: 18, category: "doors", finish: "mill" },
    { id: 19, category: "curtain_walls", finish: "mill" },
    { id: 20, category: "balustrades", finish: "mill" },
  ];

  return imageData.map((img) => ({
    id: `local-${img.id}`,
    image_url: `/images/image_${img.id}.jpg`,
    project_name: "", // Admin will fill in
    description: "", // Admin will fill in
    category: img.category,
    finish: img.finish,
    location: "", // Admin will fill in
  }));
};

export default function GalleryPage() {
  useDocumentTitle(
    "Project Gallery",
    "Completed projects across Nairobi — aluminium, glass and interior work: windows, doors, curtain walls, partitions, balustrades, ceilings, cabinets and more.",
  );

  const [searchParams, setSearchParams] = useSearchParams();
  const category = searchParams.get("category") || "";
  const finish = searchParams.get("finish") || "";
  const search = searchParams.get("search") || "";
  const [page, setPage] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState(null);
  // Which list the lightbox is stepping through: the gallery grid, or the
  // featured strip above it.
  const [lightboxSource, setLightboxSource] = useState("grid");
  const LIMIT = 16; // 16 images per page for 4x4 grid

  // Featured photos are shown in the strip above, so the UNFILTERED grid leaves
  // them out instead of repeating them (audit #128). Once the visitor filters or
  // searches, everything matching is shown — otherwise a featured "windows"
  // photo would vanish from the Windows filter. The lightbox list below uses the
  // same rule, so a grid tile's position still maps to the right photo.
  const excludeFeatured = !category && !finish && !search;

  // Query for paginated grid display
  const { data, isLoading, error } = useQuery({
    queryKey: ["gallery", category, finish, search, page],
    queryFn: () =>
      productApi
        .getGallery({
          category: category || undefined,
          finish: finish || undefined,
          search: search || undefined,
          featured: excludeFeatured ? false : undefined,
          limit: LIMIT,
          offset: page * LIMIT,
        })
        .catch(() => {
          // Fallback to local data if API fails
          const allLocal = generateLocalGalleryData();
          const filtered = allLocal
            .filter((p) => !category || p.category === category)
            .filter((p) => !finish || p.finish === finish)
            .filter(
              (p) =>
                !search ||
                (p.project_name &&
                  p.project_name
                    .toLowerCase()
                    .includes(search.toLowerCase())) ||
                (p.description &&
                  p.description.toLowerCase().includes(search.toLowerCase())),
            );
          return {
            data: {
              data: filtered.slice(page * LIMIT, (page + 1) * LIMIT),
              total: filtered.length,
            },
          };
        }),
  });

  // Query for FULL gallery (lightbox navigation across all images).
  //
  // LAZY: only fetched once the lightbox is actually opened. It used to run on
  // every gallery page view, downloading every photo's metadata whether or not
  // anyone opened the lightbox — a payload that grows with the gallery forever.
  //
  // CEILING: limit 1000 is the backend's maximum. Past 1000 published items the
  // request would be rejected and this query would silently fall back to local
  // placeholder data. Well beyond current scale (63), but it is a real ceiling
  // and is recorded in the handover notes.
  const { data: allGalleryData } = useQuery({
    enabled: lightboxIndex !== null && lightboxSource === "grid",
    queryKey: ["gallery-all", category, finish, search, excludeFeatured],
    queryFn: () =>
      productApi
        .getGallery({
          category: category || undefined,
          finish: finish || undefined,
          search: search || undefined,
          featured: excludeFeatured ? false : undefined,
          limit: 1000, // Get all images for lightbox
        })
        .catch(() => {
          return {
            data: generateLocalGalleryData()
              .filter((p) => !category || p.category === category)
              .filter((p) => !finish || p.finish === finish)
              .filter(
                (p) =>
                  !search ||
                  (p.project_name &&
                    p.project_name
                      .toLowerCase()
                      .includes(search.toLowerCase())) ||
                  (p.description &&
                    p.description.toLowerCase().includes(search.toLowerCase())),
              ),
          };
        }),
  });

  const setFilter = (key, value) => {
    setSearchParams((prev) => {
      if (value) prev.set(key, value);
      else prev.delete(key);
      return prev;
    });
    setPage(0);
  };

  const activeFilterCount = [category, finish, search].filter(Boolean).length;

  // Same treatment as the Products page (audit #80 / BL-35): on phones the
  // stacked filters ate a third of the sticky viewport, so they collapse behind
  // a "Filters" toggle. Desktop keeps all controls inline. Audit #81 / BL-36.
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Total from API response
  const total = data?.data?.pagination?.total || 0;

  // Photos array from API response
  const photos = data?.data?.data || [];

  // NOTE: page count is computed further down as `displayTotalPages`, which
  // accounts for the local fallback data. A duplicate `_totalPages` used to sit
  // here, unused and silenced with an eslint-disable — removed.

  // If API returned no data, use fallback
  const displayPhotos =
    photos.length > 0
      ? photos
      : generateLocalGalleryData()
          .filter((p) => !category || p.category === category)
          .filter((p) => !finish || p.finish === finish)
          .filter(
            (p) =>
              !search ||
              (p.project_name &&
                p.project_name.toLowerCase().includes(search.toLowerCase())) ||
              (p.description &&
                p.description.toLowerCase().includes(search.toLowerCase())),
          )
          .slice(page * LIMIT, (page + 1) * LIMIT);

  const displayTotal =
    total > 0
      ? total
      : generateLocalGalleryData()
          .filter((p) => !category || p.category === category)
          .filter((p) => !finish || p.finish === finish).length;

  const displayTotalPages = Math.ceil(displayTotal / LIMIT);

  // The featured strip's photos, for opening the lightbox over them.
  const { data: featuredData } = useFeaturedGallery();
  const featuredPhotos = (featuredData?.data?.data || []).slice(0, FEATURED_LIMIT);

  // Lightbox uses ALL images for cross-page navigation
  const gridPhotos =
    allGalleryData?.data?.data?.length > 0
      ? allGalleryData.data.data
      : generateLocalGalleryData()
          .filter((p) => !category || p.category === category)
          .filter((p) => !finish || p.finish === finish);
  const allPhotos = lightboxSource === "featured" ? featuredPhotos : gridPhotos;

  const openLightbox = (idx) => {
    setLightboxSource("grid");
    setLightboxIndex(idx);
  };
  const openFeaturedLightbox = (idx) => {
    setLightboxSource("featured");
    setLightboxIndex(idx);
  };
  const closeLightbox = () => setLightboxIndex(null);
  const prevPhoto = () =>
    setLightboxIndex((i) => (i > 0 ? i - 1 : allPhotos.length - 1));
  const nextPhoto = () =>
    setLightboxIndex((i) => (i < allPhotos.length - 1 ? i + 1 : 0));

  return (
    <div>
      {/* Hero Banner */}
      <section className="bg-charcoal-900 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-gold-400 text-sm font-medium uppercase tracking-widest mb-3">
            Our Work
          </p>
          <h1 className="text-4xl md:text-5xl font-heading font-bold text-warmwhite mb-4">
            Project Gallery
          </h1>
          <p className="text-silver-300 max-w-2xl">
            Explore our completed projects across Nairobi and Kenya. Every
            installation reflects our commitment to precision and quality.
          </p>
        </div>
      </section>

      {/* Featured Projects */}
      <FeaturedProjects onOpen={openFeaturedLightbox} />

      {/* Filters */}
      <section className="border-b border-charcoal-600 bg-charcoal-800 sticky top-16 z-20">
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 md:py-4">
          {/* ---- MOBILE: compact bar — a Filters toggle + the result count ---- */}
          <div className="flex items-center justify-between gap-3 md:hidden">
            <button
              type="button"
              onClick={() => setFiltersOpen((open) => !open)}
              aria-expanded={filtersOpen}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-md bg-charcoal-700 border border-charcoal-600 text-sm text-warmwhite hover:border-cobalt/50 transition-colors"
            >
              <svg className="w-4 h-4 text-silver-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4h18M7 12h10M11 20h2" />
              </svg>
              Filters
              {activeFilterCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1 rounded-full bg-cobalt text-warmwhite text-xs font-medium">
                  {activeFilterCount}
                </span>
              )}
              <svg className={`w-4 h-4 text-silver-400 transition-transform ${filtersOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            <span className="text-sm text-silver-500 flex-shrink-0">
              {displayTotal > 0 ? `${displayPhotos.length} of ${displayTotal}` : "No projects"}
            </span>
          </div>

          {/* MOBILE: the controls, revealed on demand. Absolutely positioned so
              opening them overlays the grid instead of shoving it down. */}
          {filtersOpen && (
            <div className="md:hidden absolute inset-x-0 top-full bg-charcoal-800 border-b border-charcoal-600 shadow-xl px-4 py-4 space-y-3 z-30">
              <CustomSelect
                value={category}
                onChange={(value) => setFilter("category", value)}
                options={CATEGORIES}
              />
              <CustomSelect
                value={finish}
                onChange={(value) => setFilter("finish", value)}
                options={FINISHES}
              />
              <input
                type="text"
                placeholder="Search projects..."
                value={search}
                onChange={(e) => setFilter("search", e.target.value)}
                className="input-field w-full text-sm h-9"
              />
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchParams({});
                    setPage(0);
                    setFiltersOpen(false);
                  }}
                  className="text-sm text-silver-400 hover:text-warmwhite underline"
                >
                  Clear filters
                </button>
              )}
            </div>
          )}

          {/* ---- DESKTOP: all controls inline ---- */}
          <div className="hidden md:flex md:items-center gap-4">
            <CustomSelect
              value={category}
              onChange={(value) => setFilter("category", value)}
              options={CATEGORIES}
            />
            <CustomSelect
              value={finish}
              onChange={(value) => setFilter("finish", value)}
              options={FINISHES}
            />
            <input
              type="text"
              placeholder="Search projects..."
              value={search}
              onChange={(e) => setFilter("search", e.target.value)}
              className="input-field flex-1 md:min-w-[200px] text-sm h-9"
            />
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSearchParams({});
                  setPage(0);
                }}
                className="text-sm text-silver-400 hover:text-warmwhite underline whitespace-nowrap"
              >
                Clear filters
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Gallery Grid - 4x4 Grid Layout */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {isLoading ? (
          <div className="flex justify-center py-16">
            <LoadingSpinner size="lg" />
          </div>
        ) : error ? (
          <div className="card text-center py-12 mx-4">
            <p className="text-red-400">Failed to load gallery.</p>
          </div>
        ) : displayPhotos.length === 0 ? (
          <div className="card text-center py-16 mx-4">
            <p className="text-silver-400 text-lg mb-4">
              No images found matching your filters.
            </p>
            <button
              onClick={() => setSearchParams({})}
              className="btn-primary text-sm"
            >
              View All Gallery
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 xs:grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
              {displayPhotos.map((photo, idx) => (
                <ImageGalleryItem
                  key={photo.id}
                  photo={photo}
                  // Global index computed arithmetically rather than by
                  // searching the full list — that search is what forced every
                  // photo to be loaded up front just to render the grid.
                  onClick={() => openLightbox(page * LIMIT + idx)}
                />
              ))}
            </div>

            {/* Pagination */}
            {displayTotalPages > 1 && (
              <div className="flex justify-center items-center gap-4 mt-12">
                <button
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0}
                  className="btn-ghost text-sm disabled:opacity-30"
                >
                  Previous
                </button>
                <span className="text-sm text-silver-400">
                  Page {page + 1} of {displayTotalPages}
                </span>
                <button
                  onClick={() =>
                    setPage((p) => Math.min(displayTotalPages - 1, p + 1))
                  }
                  disabled={page >= displayTotalPages - 1}
                  className="btn-ghost text-sm disabled:opacity-30"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {/* Lightbox Modal */}
      {lightboxIndex !== null && allPhotos[lightboxIndex] && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4"
          onClick={closeLightbox}
        >
          <button
            className="absolute top-4 right-4 text-white/70 hover:text-white text-3xl z-20 touch-target"
            onClick={closeLightbox}
          >
            &times;
          </button>
          <button
            className="absolute left-4 top-1/2 -translate-y-1/2 text-white/70 hover:text-white text-4xl z-20 touch-target"
            onClick={(e) => {
              e.stopPropagation();
              prevPhoto();
            }}
          >
            &#8249;
          </button>
          <button
            className="absolute right-4 top-1/2 -translate-y-1/2 text-white/70 hover:text-white text-4xl z-20 touch-target"
            onClick={(e) => {
              e.stopPropagation();
              nextPhoto();
            }}
          >
            &#8250;
          </button>
          <div
            className="max-w-6xl max-h-[90vh] w-full"
            onClick={(e) => e.stopPropagation()}
          >
            {allPhotos[lightboxIndex].image_url ? (
              (() => {
                const lightboxIsVideo = isGalleryVideo(allPhotos[lightboxIndex]);
                const videoSrc = getGalleryVideoSrc(allPhotos[lightboxIndex].image_url);

                return lightboxIsVideo ? (
                  // 🔴 `max-w-full` alone is a CAP, not a sizing rule — a
                  // <video> with no explicit width renders at its intrinsic
                  // size (small for this footage: 848×480) until forced
                  // wider, so it sat tiny in a mostly-empty modal rather than
                  // filling it the way a big photo naturally does under the
                  // same classes. `w-full` makes it actually fill the
                  // available width; `object-contain` still preserves aspect
                  // ratio against `max-h-[80vh]`.
                  //
                  // `autoPlay` + `muted` also made "is it playing?" ambiguous
                  // — some browsers/engagement-score policies silently refuse
                  // autoplay even when muted, leaving a paused video with no
                  // visible cue that it needs a manual tap. Dropped both: the
                  // native play button is already visible, and pressing it
                  // now starts playback WITH sound, matching what pressing
                  // play anywhere else means.
                  <video
                    key={videoSrc}
                    src={videoSrc}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full max-h-[80vh] object-contain rounded-lg shadow-2xl bg-black"
                    onError={(e) =>
                      console.error(
                        "Lightbox video failed:",
                        allPhotos[lightboxIndex].image_url,
                        e.target.error,
                      )
                    }
                  >
                    Your browser does not support the video tag.
                  </video>
                ) : (
                  <img
                    src={getGalleryImageSrc(allPhotos[lightboxIndex].image_url, 1600)}
                    alt={allPhotos[lightboxIndex].project_name || "Project photo"}
                    className="max-w-full max-h-[80vh] object-contain rounded-lg shadow-2xl"
                    loading="eager"
                  />
                );
              })()
            ) : (
              <div className="text-silver-500 text-center py-20">
                No image available
              </div>
            )}
            <div className="mt-4 px-4">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm text-silver-500">
                  Image {lightboxIndex + 1} of {allPhotos.length}
                </span>
                <div className="flex gap-2">
                  {allPhotos[lightboxIndex].category && (
                    <span className="badge-cobalt text-xs capitalize">
                      {allPhotos[lightboxIndex].category.replace(/_/g, " ")}
                    </span>
                  )}
                  {allPhotos[lightboxIndex].finish && (
                    <span className="badge-charcoal text-xs capitalize">
                      {allPhotos[lightboxIndex].finish}
                    </span>
                  )}
                </div>
              </div>
              {allPhotos[lightboxIndex].project_name && (
                <h3 className="text-warmwhite font-heading text-xl mb-2">
                  {allPhotos[lightboxIndex].project_name}
                </h3>
              )}
              {allPhotos[lightboxIndex].location && (
                <p className="text-silver-400 text-sm">
                  {allPhotos[lightboxIndex].location}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
