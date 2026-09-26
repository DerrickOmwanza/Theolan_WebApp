import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { productApi } from "../services/api.js";
import CustomSelect from "../components/CustomSelect.jsx";

// ============================================
// UI Constants
// ============================================
// Filter options come from the shared taxonomy. This page's finish list was
// previously missing "mill" entirely, so mill-finish products were unfilterable.
import {
  CATEGORY_FILTER_OPTIONS as CATEGORIES,
  FINISH_FILTER_OPTIONS as FINISHES,
} from "../data/taxonomy.js";
import useDocumentTitle from "../hooks/useDocumentTitle.js";
import catalogueImage from "../utils/catalogueImage.js";

const SORT_OPTIONS = [
  { value: "", label: "Default" },
  { value: "price_asc", label: "Price: Low → High" },
  { value: "price_desc", label: "Price: High → Low" },
  { value: "name", label: "Name A-Z" },
];

const PLACEHOLDER_IMAGE = "/placeholder.svg";

export default function ProductsPage() {
  useDocumentTitle(
    "Products & Prices",
    "Browse windows, doors, curtain walls, partitions, balustrades, shower cubicles, gypsum ceilings, cabinets and floor tiling with prices per square metre.",
  );

  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Parse filters from URL
  const filterCategory = searchParams.get("category") || "";
  const filterFinish = searchParams.get("finish") || "";
  const filterSort = searchParams.get("sort_by") || "";
  const filterPage = parseInt(searchParams.get("page") || "1", 10);

  const activeFilterCount = [filterCategory, filterFinish, filterSort].filter(
    Boolean,
  ).length;

  // On phones the three stacked dropdowns took up ~a third of the screen while
  // sticky, so they now collapse behind a "Filters" button (sticky bar stays a
  // single compact row). Desktop keeps all three inline. Audit #80 / BL-35.
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Pagination state - using 1-based numbering for display
  const ITEMS_PER_PAGE = 12;

  // Update filter and reset pagination
  const setFilter = (key, value) => {
    setSearchParams((prev) => {
      if (value) {
        prev.set(key, value);
      } else {
        prev.delete(key);
      }
      // Reset page on filter change
      prev.delete("page");
      return prev;
    });
  };

  // Fetch products from API with filters
  const { data: productsData, isLoading, error: queryError } = useQuery({
    queryKey: ["products", filterCategory, filterFinish, filterSort, filterPage, ITEMS_PER_PAGE],
    queryFn: () => productApi.list({
      category: filterCategory || undefined,
      finish: filterFinish || undefined,
      sort_by: filterSort || undefined,
      limit: ITEMS_PER_PAGE,
      offset: (filterPage - 1) * ITEMS_PER_PAGE,
    }),
    // v5 API — `keepPreviousData: true` was removed in v5 and silently ignored,
    // which is why paging here flashed a loading state.
    placeholderData: keepPreviousData,
  });

  // Extract data and map image_url to image for UI compatibility
  const products = (productsData?.data?.data || []).map(p => ({
    ...p,
    // Bundled photos are swapped for small WebP copies (audit #125).
    image: catalogueImage(p.image_url || p.image) || null,
  }));

  const totalProducts = productsData?.data?.pagination?.total || 0;
  const totalPages = Math.ceil(totalProducts / ITEMS_PER_PAGE);

  // Update URL when page changes
  const currentPage = filterPage;
  const totalPagesComputed = Math.max(totalPages, Math.ceil((products.length || 0) / ITEMS_PER_PAGE));

  // Handle page navigation
  const goToPage = (page) => {
    if (page < 1 || page > totalPagesComputed) return;
    setSearchParams((prev) => {
      prev.set("page", page.toString());
      return prev;
    });
  };

  // Get Quote handler - navigates to quote calculator with product details pre-filled
  const handleGetQuote = (product) => {
    const params = new URLSearchParams();
    params.set("product_id", product.id);
    params.set("product_name", product.name);
    params.set("basePrice", product.base_price_per_sqm_kes);
    params.set("category", product.category);
    params.set("finish", product.finish || "bronze");
    navigate(`/quote?${params.toString()}`);
  };

  // Modal state for full product details
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);

  const openModal = (product) => {
    setSelectedProduct(product);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setSelectedProduct(null);
  };

  // Handle escape key for modal
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === "Escape" && modalOpen) {
        closeModal();
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [modalOpen]);

  // Handle click outside modal
  const handleBackdropClick = (e) => {
    if (e.target === e.currentTarget) {
      closeModal();
    }
  };

  if (isLoading) {
    return (
      <div>
        {/* Hero Banner */}
        <section className="bg-charcoal-900 py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <p className="text-gold-400 text-sm font-medium uppercase tracking-widest mb-3">
              Our Products
            </p>
            <h1 className="text-4xl md:text-5xl font-heading font-bold text-warmwhite mb-4">
              Product Catalogue
            </h1>
          </div>
        </section>

        {/* Loading State */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-2 border-gold-400 border-t-transparent mx-auto mb-4"></div>
            <p className="text-silver-400">Loading products...</p>
          </div>
        </section>
      </div>
    );
  }

  if (queryError) {
    return (
      <div>
        {/* Hero Banner */}
        <section className="bg-charcoal-900 py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <p className="text-gold-400 text-sm font-medium uppercase tracking-widest mb-3">
              Our Products
            </p>
            <h1 className="text-4xl md:text-5xl font-heading font-bold text-warmwhite mb-4">
              Product Catalogue
            </h1>
          </div>
        </section>

        {/* Error State */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="card text-center py-12">
            <p className="text-red-400 mb-4">Failed to load products. Please try again later.</p>
            <button
              onClick={() => window.location.reload()}
              className="btn-secondary"
            >
              Retry
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div>
      {/* Hero Banner */}
      <section className="bg-charcoal-900 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-gold-400 text-sm font-medium uppercase tracking-widest mb-3">
            Our Products
          </p>
          <h1 className="text-4xl md:text-5xl font-heading font-bold text-warmwhite mb-4">
            Product Catalogue
          </h1>
          <p className="text-silver-300 max-w-2xl">
            Browse our full range of precision-crafted aluminium, glass and
            interior products. Each item displays high-quality visuals — filter
            by category and finish to find exactly what you need.
          </p>
        </div>
      </section>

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
              {totalProducts > 0 ? `${products.length} of ${totalProducts}` : "No products"}
            </span>
          </div>

          {/* MOBILE: the dropdowns, revealed on demand. Absolutely positioned so
              opening them overlays the grid instead of shoving it down. */}
          {filtersOpen && (
            <div className="md:hidden absolute inset-x-0 top-full bg-charcoal-800 border-b border-charcoal-600 shadow-xl px-4 py-4 space-y-3 z-30">
              <CustomSelect
                value={filterCategory}
                onChange={(value) => setFilter("category", value)}
                options={CATEGORIES}
              />
              <CustomSelect
                value={filterFinish}
                onChange={(value) => setFilter("finish", value)}
                options={FINISHES}
              />
              <CustomSelect
                value={filterSort}
                onChange={(value) => setFilter("sort_by", value)}
                options={SORT_OPTIONS}
              />
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchParams({});
                    setFiltersOpen(false);
                  }}
                  className="text-sm text-silver-400 hover:text-warmwhite underline"
                >
                  Clear filters
                </button>
              )}
            </div>
          )}

          {/* ---- DESKTOP: all three inline, always visible ---- */}
          <div className="hidden md:flex md:items-center gap-4">
            <CustomSelect
              value={filterCategory}
              onChange={(value) => setFilter("category", value)}
              options={CATEGORIES}
            />
            <CustomSelect
              value={filterFinish}
              onChange={(value) => setFilter("finish", value)}
              options={FINISHES}
            />
            <CustomSelect
              value={filterSort}
              onChange={(value) => setFilter("sort_by", value)}
              options={SORT_OPTIONS}
            />
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={() => setSearchParams({})}
                className="text-sm text-silver-400 hover:text-warmwhite underline whitespace-nowrap"
              >
                Clear filters
              </button>
            )}
            <span className="text-sm text-silver-500 ml-auto whitespace-nowrap">
              {totalProducts > 0 ? `${products.length} of ${totalProducts} products` : "No products"}
            </span>
          </div>
        </div>
      </section>

      {/* Products Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {products.length === 0 ? (
          <div className="card text-center py-12">
            <p className="text-silver-400 mb-4">No products found matching your filters.</p>
            <button
              onClick={() => {
                setSearchParams({});
              }}
              className="btn-secondary"
            >
              Clear Filters
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-6">
              {products.map((product) => {
                const productImage = product.image || PLACEHOLDER_IMAGE;
                
                return (
                  <div
                    key={product.id}
                    /* IMAGE-LED. A catalogue sells on the photograph, so the
                       image gets the space and the text stays minimal.
                       Two earlier attempts were wrong for this page: two-up
                       squeezed the text into fragments, and a horizontal
                       thumbnail layout shrank the image to 96px in service of a
                       description that already has a "Read More". */
                    className="card group hover:border-cobalt/50 transition-all block"
                  >
                    {/* Product Image */}
                    {/* Taller on phones than on desktop: at one card per row the
                        image is the product, so give it the room. */}
                    <div className="relative h-64 sm:h-48 mb-4 overflow-hidden rounded-lg bg-charcoal-700">
                      <img
                        src={productImage}
                        alt={product.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        loading="lazy"
                        decoding="async"
                      />
                    </div>

                    {/* Product Info */}
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className="min-w-0">
                        <h3 className="text-base sm:text-lg font-heading font-semibold text-warmwhite group-hover:text-cobalt-300 transition-colors">
                          {product.name}
                        </h3>
                        <p className="text-sm text-silver-500 capitalize">
                          {product.category?.replace(/_/g, " ")}
                        </p>
                      </div>
                      {product.finish && (
                        <span className="badge bg-charcoal-600 text-silver-300 capitalize text-xs flex-shrink-0">
                          {product.finish}
                        </span>
                      )}
                    </div>

                    {/* On phones the description is hidden and only "Read More"
                        remains: a truncated two-line blurb costs vertical space
                        the photograph should be using, and the full text is one
                        tap away in the modal. Shown from sm up, where there is
                        room for both. */}
                    {product.description && (
                      <>
                        {/* `hidden sm:line-clamp-2`, NOT `hidden sm:block …
                            line-clamp-2`. line-clamp works by setting
                            `display: -webkit-box`, so adding `sm:block`
                            overrode it and every description rendered in full
                            on desktop, making the cards enormous. Applying the
                            clamp as the sm-and-up display utility keeps both
                            behaviours. */}
                        <p className="hidden sm:line-clamp-2 text-sm text-silver-400 mb-2">
                          {product.description}
                        </p>
                        <button
                          onClick={() => openModal(product)}
                          className="text-xs text-cobalt-400 hover:text-cobalt-300 underline"
                        >
                          Read More
                        </button>
                      </>
                    )}

                    {/* Price & CTA */}
                    <div className="flex flex-wrap items-end justify-between gap-2 mt-auto pt-2 border-t border-charcoal-600">
                      <div>
                        <p className="text-xs text-silver-500">From</p>
                        <p className="text-base sm:text-lg font-semibold text-gold-400 whitespace-nowrap">
                          KES {Number(product.base_price_per_sqm_kes).toLocaleString()}
                          <span className="text-xs text-silver-500 font-normal">
                            /sqm
                          </span>
                        </p>
                      </div>
                      {/* Always visible on phones. This was opacity-0 until hover
                          — and a phone has no hover, so the main call to action
                          on the catalogue was effectively invisible to most
                          customers. Hover-reveal is kept for desktop. */}
                      <button
                        onClick={() => handleGetQuote(product)}
                        className="btn-primary text-xs px-3 py-1.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity flex-shrink-0"
                      >
                        Get Quote
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination - Always visible */}
            <div className="flex justify-center items-center gap-6 mt-12 mb-8">
              <button
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage === 1}
                className="btn-ghost text-sm disabled:opacity-30"
              >
                ◀ Previous
              </button>
              <span className="text-sm text-silver-400 font-medium">
                Page {currentPage} of {totalPagesComputed}
              </span>
              <button
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage === totalPagesComputed}
                className="btn-ghost text-sm disabled:opacity-30"
              >
                Next ▶
              </button>
            </div>
          </>
        )}
      </section>

      {/* Product Details Modal */}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto"
          onClick={handleBackdropClick}
        >
          <div
            className="bg-charcoal-800 rounded-xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between p-4 border-b border-charcoal-600">
              <h3 className="text-lg font-heading font-semibold text-warmwhite">
                {selectedProduct.name}
              </h3>
              <button
                onClick={closeModal}
                className="text-silver-400 hover:text-warmwhite transition-colors"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-4">
              {/* Product Image */}
              <div className="relative h-48 mb-4 rounded-lg overflow-hidden bg-charcoal-700">
                <img
                  src={selectedProduct.image || PLACEHOLDER_IMAGE}
                  alt={selectedProduct.name}
                  className="w-full h-full object-cover"
                />
              </div>

              {/* Product Details */}
              <div className="mb-4">
                <div className="flex flex-wrap gap-2 mb-2">
                  <span className="badge bg-charcoal-600 text-silver-300 capitalize text-xs">
                    {selectedProduct.category?.replace(/_/g, " ")}
                  </span>
                  {selectedProduct.finish && (
                    <span className="badge bg-charcoal-600 text-silver-300 capitalize text-xs">
                      {selectedProduct.finish}
                    </span>
                  )}
                  {selectedProduct.published === false && (
                    <span className="badge bg-red-900/30 text-red-300 capitalize text-xs">
                      Unpublished
                    </span>
                  )}
                </div>
              </div>

              {/* Description */}
              {selectedProduct.description && (
                <div className="mb-4">
                  <h4 className="font-body text-sm font-medium text-silver-300 mb-2">Description</h4>
                  <p className="text-sm text-warmwhite leading-relaxed">
                    {selectedProduct.description}
                  </p>
                </div>
              )}

              {/* Price */}
              <div className="mb-6">
                <p className="text-xs text-silver-500 mb-1">Price per m²</p>
                <p className="text-2xl font-semibold text-gold-400">
                  KES {Number(selectedProduct.base_price_per_sqm_kes).toLocaleString()}
                </p>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex gap-3 p-4 border-t border-charcoal-600">
              <button
                onClick={closeModal}
                className="flex-1 btn-secondary"
              >
                Close
              </button>
              <button
                onClick={() => {
                  closeModal();
                  handleGetQuote(selectedProduct);
                }}
                className="flex-1 btn-primary"
              >
                Get Quote
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
