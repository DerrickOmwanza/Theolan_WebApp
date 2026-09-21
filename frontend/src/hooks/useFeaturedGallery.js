import { useQuery } from "@tanstack/react-query";
import { productApi } from "../services/api.js";

// Matches MAX_FEATURED_GALLERY in the backend's productService — the API will not
// let more than this many photos be featured.
export const FEATURED_LIMIT = 6;

/**
 * The photos an admin has marked "featured" (audit #128).
 *
 * Shared by the strip and the gallery page (which needs the same list to open
 * the lightbox over it). One query key, so React Query fetches it once.
 */
export default function useFeaturedGallery() {
  return useQuery({
    queryKey: ["featured-gallery"],
    queryFn: () =>
      productApi
        .getGallery({ limit: FEATURED_LIMIT, featured: true })
        .catch(() => ({ data: { data: [] } })),
  });
}
