import { Outlet, Link } from "react-router-dom";

export default function AuthLayout() {
  return (
    /* h-dvh + overflow-hidden pins header and footer to the viewport; only
       <main> scrolls. Previously this was min-h-screen with everything
       flowing in one column, so a tall form (signup) scrolled the header
       away with the rest of the page — on a short form (login) there was
       nothing to scroll, but a tall one lost the logo/nav entirely instead
       of just scrolling its own content underneath it. */
    <div className="h-dvh flex flex-col overflow-hidden bg-charcoal-900">
      {/* Minimal header with logo — flex-shrink-0 so it keeps its natural
          height and is never the thing that gets squeezed. */}
      <header className="flex-shrink-0 py-4 px-6">
        <Link to="/" className="flex items-center gap-3">
          <img
            src="/images/logo.png"
            alt="The Olan Alum-int Ltd"
            className="h-16 w-auto object-contain"
          />
          <div>
            <p className="text-warmwhite font-bold text-lg leading-tight">
              The Olan Alum-int Ltd
            </p>
            <p className="text-xs text-gold-400 uppercase tracking-wider">
              Dream, create, live and inspire
            </p>
          </div>
        </Link>
      </header>

      {/* Centered auth form. min-h-0 lets this flex child actually shrink
          and scroll instead of growing the shell (same fix as the
          dashboards, audit #55). `my-auto` on the inner wrapper — not
          items-center on this element — centers it vertically ONLY while
          it fits; the classic flexbox bug with centered + overflowing
          content is that the browser clips it from both ends instead of
          letting you scroll to the top. `my-auto` degrades cleanly to
          top-aligned-and-fully-scrollable once content is taller than the
          space available, which is exactly the signup case. */}
      <main className="flex-1 min-h-0 overflow-y-auto flex justify-center px-4 py-4 sm:py-8">
        <div className="w-full max-w-md my-auto">
          <Outlet />
        </div>
      </main>

      {/* Minimal footer */}
      <footer className="flex-shrink-0 py-4 text-center">
        <p className="text-xs text-silver-600">
          &copy; {new Date().getFullYear()} The Olan Alum-int Ltd
        </p>
      </footer>
    </div>
  );
}
