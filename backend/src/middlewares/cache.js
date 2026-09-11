/**
 * HTTP cache policy for the API.
 *
 * DEFAULT: `no-store` on every `/api/` response (applied in server.js). The API
 * is almost entirely per-user, mutable data — auth, orders, bookings, payments —
 * where a stale response is worse than a slow one. ETags are also disabled
 * globally (server.js `app.set('etag', false)`) so the browser never sends a
 * conditional request: a past bug had axios return an *empty body* on a `304 Not
 * Modified` revalidation, which looked like "the data disappeared".
 *
 * EXCEPTION: a few PUBLIC, read-only, rarely-changing GET endpoints — the
 * product catalogue and the gallery — may be cached briefly by the browser.
 * `publicShortCache` opts those routes in. It uses a plain `max-age` with **no**
 * revalidation directive and **no** ETag, so when the entry expires the browser
 * issues a normal full GET, never a conditional one — the empty-body-on-304 bug
 * cannot recur. It also only applies the header to a 2xx response, so a
 * transient error is never cached.
 *
 * On the current free single instance the win is just repeat-view / fast-
 * pagination load on the sleepy backend. It compounds once a CDN or Redis sits
 * in front (BL-04 / BL-07): `public` responses become shareable across users.
 *
 * 🔴 Was `max-age=60`. Launch-day feedback: a customer/admin re-checking a
 * just-made catalogue edit had to wait up to a full minute, and repeated
 * refreshes inside that window are all served from the SAME cached response
 * — refreshing doesn't help until the 60s genuinely elapse, which read as
 * "broken", not "slow". Shortened to 15s: still absorbs the rapid-fire
 * repeat requests this exists for (a filter click, a pagination click,
 * someone re-opening the page seconds later), while making an edit visible
 * to everyone within 15s instead of 60. Audit #103.
 */

/** Default: never cache. */
export const noStore = (req, res, next) => {
  res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
  next();
};

/**
 * Opt a public, read-only GET route into a short browser cache (~15s).
 * Long enough to absorb repeat views and rapid filter/pagination clicks, short
 * enough that a catalogue edit is visible to everyone almost immediately.
 * Overrides the `noStore` default set upstream, but only for a successful
 * response.
 */
export const publicShortCache = (req, res, next) => {
  const sendJson = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      res.set('Cache-Control', 'public, max-age=15');
    }
    return sendJson(body);
  };
  next();
};
