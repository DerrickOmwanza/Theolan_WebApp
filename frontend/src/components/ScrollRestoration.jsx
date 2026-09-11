import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

// Restores scroll position across a hard refresh. Confirmed empirically
// against production (audit #103 follow-up): the browser's own
// `history.scrollRestoration = "auto"` does NOT hold here, because this is
// an SPA where most of a page's height comes in after an async React Query
// fetch — by the time the browser makes its one early restore attempt, the
// document is still short (skeleton/loading state) and the target offset
// doesn't exist yet, so it silently clamps to 0. Taking manual control and
// retrying while content is still growing fixes it.
//
// Only restores on a genuine full page load (this component's own first
// mount). Every SPA route change after that scrolls to top instead — see
// the pathname effect below (audit #104 follow-up: this didn't happen at
// all before, since nothing in the app ever reset scroll on navigate).
export default function ScrollRestoration() {
  const location = useLocation();
  const hasRestoredRef = useRef(false);
  const isFirstPathRef = useRef(true);

  useEffect(() => {
    if ("scrollRestoration" in history) {
      history.scrollRestoration = "manual";
    }
  }, []);

  // Save scroll position continuously, keyed by path, so a refresh on THIS
  // path has something to restore. rAF-throttled to avoid flooding
  // sessionStorage on every scroll event.
  useEffect(() => {
    const key = `scrollPos:${location.pathname}`;
    let frame = null;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        sessionStorage.setItem(key, String(window.scrollY));
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [location.pathname]);

  useEffect(() => {
    if (hasRestoredRef.current) return;
    hasRestoredRef.current = true;

    const key = `scrollPos:${location.pathname}`;
    const target = Number(sessionStorage.getItem(key));
    if (!target) return;

    // Retry for a few seconds while the page's content (and therefore its
    // scrollable height) is still loading in. Gives up quietly if it never
    // reaches that height — same as today's behaviour, not worse.
    let attempts = 0;
    const maxAttempts = 50;
    const tryRestore = () => {
      attempts += 1;
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (maxScroll >= target) {
        // `instant`, not the default: `html { scroll-behavior: smooth }`
        // (styles/index.css, for anchor-link nav) would otherwise animate
        // this into view on every refresh instead of landing there directly.
        window.scrollTo({ top: target, left: 0, behavior: "instant" });
      } else if (attempts < maxAttempts) {
        setTimeout(tryRestore, 100);
      }
    };
    tryRestore();
    // Only ever run once, for the path present at first mount (a real load).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Scroll to top on every SPA route change — except the very first path,
  // which is a real page load and must be left to the restore effect above
  // (it may be mid-retry, restoring a refreshed page's saved position).
  useEffect(() => {
    if (isFirstPathRef.current) {
      isFirstPathRef.current = false;
      return;
    }
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [location.pathname]);

  return null;
}
