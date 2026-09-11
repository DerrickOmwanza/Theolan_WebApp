import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

// The dashboards (AdminLayout, ClientLayout) pin the shell to the viewport
// (`h-screen overflow-hidden`) and scroll *inside* their own
// `<main class="... overflow-y-auto ...">` instead — see the min-h-0 note in
// both layout files (audit #55). Public/auth pages have no such wrapper and
// scroll the window normally. This component has to work with whichever one
// is actually in effect for the current route, or it silently no-ops on
// half the app — which is exactly what shipped first (audit #105): the
// original version only ever touched `window`, so it did nothing for
// /orders, /bookings, /account/*, or any /admin/* page.
function getScrollContainer() {
  const el = document.querySelector("main.overflow-y-auto");
  return el || window;
}

function getScrollTop(container) {
  return container === window ? window.scrollY : container.scrollTop;
}

function getMaxScroll(container) {
  return container === window
    ? document.documentElement.scrollHeight - window.innerHeight
    : container.scrollHeight - container.clientHeight;
}

function scrollContainerTo(container, top) {
  // `instant`, not the default: `html { scroll-behavior: smooth }`
  // (styles/index.css, for anchor-link nav) would otherwise animate this
  // into view every time instead of landing there directly.
  container.scrollTo({ top, left: 0, behavior: "instant" });
}

// Restores scroll position across a hard refresh, and resets it to top on
// SPA navigation. Confirmed empirically (audit #104): the browser's own
// `history.scrollRestoration = "auto"` does NOT hold here, because this is
// an SPA where most of a page's height comes in after an async React Query
// fetch — by the time the browser makes its one early restore attempt, the
// document is still short (skeleton/loading state) and the target offset
// doesn't exist yet, so it silently clamps to 0. Taking manual control and
// retrying while content is still growing fixes it.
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
  // path has something to restore. A single capturing listener on `window`
  // catches scroll events from BOTH the window itself and any inner
  // `overflow-y-auto` container — `scroll` doesn't bubble, but capture-phase
  // listeners still see it on the way down to whatever element actually
  // scrolled (`event.target`). Set up once: it needs no rebinding when the
  // active container changes between routes. rAF-throttled to avoid
  // flooding sessionStorage on every scroll tick.
  useEffect(() => {
    let frame = null;
    const onScroll = (event) => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        const target = event.target;
        const scrollTop =
          target === document || target === window ? window.scrollY : target.scrollTop;
        sessionStorage.setItem(
          `scrollPos:${window.location.pathname}`,
          String(scrollTop),
        );
      });
    };
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll, { capture: true });
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  // Only restores on a genuine full page load (this component's own first
  // mount) — not on every SPA route change, where resetting to top (below)
  // is the correct behaviour instead.
  useEffect(() => {
    if (hasRestoredRef.current) return;
    hasRestoredRef.current = true;

    const key = `scrollPos:${location.pathname}`;
    const target = Number(sessionStorage.getItem(key));
    if (!target) return;

    // Retry for a few seconds while the page's content — and, on a
    // dashboard, its lazy-loaded layout chunk — is still loading in. Also
    // naturally covers the container not existing yet: `getScrollContainer`
    // falls back to `window` until the real `<main>` mounts, so the height
    // check below keeps failing (and retrying) until it does. Gives up
    // quietly if it never reaches that height — same as no restore at all.
    let attempts = 0;
    const maxAttempts = 50;
    const tryRestore = () => {
      attempts += 1;
      const container = getScrollContainer();
      if (getMaxScroll(container) >= target) {
        scrollContainerTo(container, target);
      } else if (attempts < maxAttempts) {
        setTimeout(tryRestore, 100);
      }
    };
    tryRestore();
    // Only ever run once, for the path present at first mount (a real load).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reset to top on every SPA route change — except the very first path,
  // which is a real page load and is left to the restore effect above (it
  // may still be mid-retry, restoring a refreshed page's saved position).
  // Matters most on the dashboards: sibling routes under the same layout
  // (e.g. /orders -> /bookings) share the same <main>, which otherwise
  // carries its scroll position over exactly like the window used to.
  useEffect(() => {
    if (isFirstPathRef.current) {
      isFirstPathRef.current = false;
      return;
    }
    const container = getScrollContainer();
    if (getScrollTop(container) !== 0) {
      scrollContainerTo(container, 0);
    }
  }, [location.pathname]);

  return null;
}
