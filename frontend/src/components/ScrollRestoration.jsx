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
// mount) — not on every SPA route change, where landing at the top is the
// existing, correct behaviour and must not change.
export default function ScrollRestoration() {
  const location = useLocation();
  const hasRestoredRef = useRef(false);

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

  return null;
}
