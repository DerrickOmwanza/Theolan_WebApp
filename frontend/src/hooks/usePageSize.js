import { useEffect, useState } from "react";

/**
 * How many list items to show per page, based on screen width.
 *
 * WHY: 20 records per page is comfortable on a laptop and a very long scroll on
 * a phone, where each record renders as a full-width card rather than a table
 * row. Ten keeps a mobile page to a sensible length at the cost of paging more
 * often — a trade the project owner chose deliberately.
 *
 * Breakpoint matches Tailwind's `sm` (640px), so the behaviour changes at the
 * same width the card layouts do.
 *
 * Uses matchMedia rather than a resize listener: it fires only when the query's
 * result actually flips, not on every pixel of a resize.
 *
 * @param {number} mobile - items per page below 640px
 * @param {number} desktop - items per page at 640px and above
 */
export default function usePageSize(mobile = 10, desktop = 20) {
  const getMatches = () =>
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 639px)").matches;

  const [isMobile, setIsMobile] = useState(getMatches);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 639px)");
    const onChange = (e) => setIsMobile(e.matches);

    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  return isMobile ? mobile : desktop;
}
