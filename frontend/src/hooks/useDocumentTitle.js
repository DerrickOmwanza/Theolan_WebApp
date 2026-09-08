import { useEffect } from "react";

const SITE_NAME = "The Olan Alum-int Ltd";

/**
 * Set the page title and meta description per route.
 *
 * WHY: every page shared one static title from index.html, so Google saw seven
 * pages all called "The Olan Alum-int Ltd" — the title is the single strongest
 * on-page ranking signal and the text a searcher actually clicks.
 *
 * LIMITATION worth understanding: this runs in JavaScript. Google executes JS
 * and will pick these up, but WhatsApp, Facebook and LinkedIn do NOT — they
 * read only the static tags in index.html. So link previews always show the
 * generic site description regardless of the page shared. Fixing that properly
 * needs server-side rendering or prerendering, which is a much larger change.
 *
 * @param {string} title - page title, without the site name
 * @param {string} [description] - meta description for this page
 */
export default function useDocumentTitle(title, description) {
  useEffect(() => {
    const previous = document.title;
    document.title = title ? `${title} — ${SITE_NAME}` : SITE_NAME;

    let metaEl;
    let previousDescription;
    if (description) {
      metaEl = document.querySelector('meta[name="description"]');
      if (metaEl) {
        previousDescription = metaEl.getAttribute("content");
        metaEl.setAttribute("content", description);
      }
    }

    // Restore on unmount so a page without its own title does not inherit the
    // previous one.
    return () => {
      document.title = previous;
      if (metaEl && previousDescription !== null && previousDescription !== undefined) {
        metaEl.setAttribute("content", previousDescription);
      }
    };
  }, [title, description]);
}
