// HTTP cache policy middleware (BL-08).
import { noStore, publicShortCache } from '../src/middlewares/cache.js';

function fakeRes(statusCode = 200) {
  return {
    statusCode,
    headers: {},
    set(key, value) {
      this.headers[key] = value;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };
}

// Minimal `next` spy — this test suite runs under jest's ESM mode where the
// `jest` global is not injected, so no `jest.fn()`.
function spy() {
  const fn = (...args) => {
    fn.calls.push(args);
  };
  fn.calls = [];
  return fn;
}

describe('cache middleware', () => {
  describe('noStore', () => {
    it('sets a no-store Cache-Control header and calls next', () => {
      const res = fakeRes();
      const next = spy();
      noStore({}, res, next);
      expect(res.headers['Cache-Control']).toBe('no-cache, no-store, must-revalidate');
      expect(next.calls.length).toBe(1);
    });
  });

  describe('publicShortCache', () => {
    it('sets a short public cache header on a 2xx response', () => {
      const res = fakeRes(200);
      publicShortCache({}, res, spy());
      res.json({ success: true });
      expect(res.headers['Cache-Control']).toBe('public, max-age=60');
    });

    it('does NOT cache a non-2xx response — the upstream no-store stands', () => {
      const res = fakeRes(200);
      noStore({}, res, spy()); // global default runs first
      publicShortCache({}, res, spy());
      res.statusCode = 500;
      res.json({ error: 'boom' });
      expect(res.headers['Cache-Control']).toBe('no-cache, no-store, must-revalidate');
    });

    it('overrides the upstream no-store for a successful response', () => {
      const res = fakeRes(200);
      noStore({}, res, spy());
      publicShortCache({}, res, spy());
      res.json({ success: true, data: [] });
      expect(res.headers['Cache-Control']).toBe('public, max-age=60');
    });

    it('still returns the response body through the wrapped json()', () => {
      const res = fakeRes(200);
      publicShortCache({}, res, spy());
      const payload = { success: true, data: { id: 1 } };
      res.json(payload);
      expect(res.body).toBe(payload);
    });
  });
});
