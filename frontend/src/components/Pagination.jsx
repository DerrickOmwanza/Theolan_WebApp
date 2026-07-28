/**
 * Pagination — shared page controls for list views.
 *
 * WHY THIS EXISTS:
 * Several list pages had NO pagination and silently truncated at the backend's
 * default limit of 20 — an admin literally could not see their 21st order, with
 * no error and no page 2. This component makes adding correct pagination cheap
 * enough that there's no excuse for hand-rolling it again.
 *
 * Page numbers are WINDOWED (1 … 4 5 6 … 20) so the control stays usable at any
 * size. A button-per-page row breaks down past roughly 20 pages.
 *
 * Props:
 *   page       — current page, 1-indexed
 *   totalPages — total number of pages
 *   onChange   — called with the new page number
 *   className  — optional extra classes on the wrapper
 */
export default function Pagination({ page, totalPages, onChange, className = "" }) {
  if (!totalPages || totalPages <= 1) return null;

  const go = (n) => onChange(Math.min(Math.max(1, n), totalPages));

  // Always show first and last; show a window around the current page.
  const windowSize = 1;
  const pages = [];
  for (let n = 1; n <= totalPages; n++) {
    const isEdge = n === 1 || n === totalPages;
    const isNear = Math.abs(n - page) <= windowSize;
    if (isEdge || isNear) {
      pages.push(n);
    } else if (pages[pages.length - 1] !== "gap") {
      pages.push("gap");
    }
  }

  const numberClass = (active) =>
    `min-w-9 h-9 px-2 rounded-md text-sm font-medium transition-colors ${
      active
        ? "bg-cobalt text-white"
        : "bg-charcoal-700 text-silver-300 hover:text-warmwhite hover:bg-charcoal-600"
    }`;

  const arrowClass =
    "px-4 py-2 rounded-md text-sm font-medium bg-charcoal-700 text-silver-300 hover:text-warmwhite disabled:opacity-40 disabled:cursor-not-allowed transition-colors";

  return (
    <nav
      aria-label="Pagination"
      className={`flex flex-wrap items-center justify-center gap-2 mt-8 ${className}`}
    >
      <button
        type="button"
        onClick={() => go(page - 1)}
        disabled={page === 1}
        className={arrowClass}
      >
        Previous
      </button>

      {pages.map((n, i) =>
        n === "gap" ? (
          <span key={`gap-${i}`} className="px-1 text-silver-600 select-none">
            …
          </span>
        ) : (
          <button
            key={n}
            type="button"
            onClick={() => go(n)}
            aria-current={n === page ? "page" : undefined}
            className={numberClass(n === page)}
          >
            {n}
          </button>
        ),
      )}

      <button
        type="button"
        onClick={() => go(page + 1)}
        disabled={page === totalPages}
        className={arrowClass}
      >
        Next
      </button>
    </nav>
  );
}
