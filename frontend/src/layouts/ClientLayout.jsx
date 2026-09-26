import { Outlet, NavLink, Link } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "../contexts/AuthContext.jsx";
import WhatsAppButton from "../components/WhatsAppButton.jsx";

const sidebarLinks = [
  {
    to: "/orders",
    label: "My Orders",
    icon: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2",
  },
  {
    to: "/bookings",
    label: "My Bookings",
    icon: "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z",
  },
  {
    to: "/account/profile",
    label: "Profile",
    icon: "M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z",
  },
  {
    to: "/account/security",
    label: "Security",
    icon: "M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z",
  },
];

export default function ClientLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, logout } = useAuth();

  const linkClass = ({ isActive }) =>
    `flex items-center gap-3 px-4 py-2.5 rounded-md text-sm font-medium transition-colors ${
      isActive
        ? "bg-cobalt/20 text-cobalt-300"
        : "text-silver-400 hover:text-warmwhite hover:bg-charcoal-600"
    }`;

  return (
    /* h-screen + overflow-hidden pins the shell to the viewport so the sidebar
       cannot stretch with the page content — the same fix already applied to
       AdminLayout. Without it, a long orders list pushed the user block and
       Log Out far below the fold. */
    <div className="flex h-app-screen overflow-hidden bg-charcoal-800">
      {/* Sidebar — desktop */}
      <aside className="hidden lg:flex lg:flex-col w-64 h-full bg-charcoal-900 border-r border-charcoal-600 overflow-y-auto">
        <div className="p-6">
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
              <p className="text-xs text-silver-500 uppercase tracking-wider">
                Dream, create, live and inspire
              </p>
            </div>
          </Link>
        </div>
        <div className="px-3 pb-3">
          <Link
            to="/"
            className="flex items-center gap-3 px-4 py-2.5 rounded-md text-sm font-medium text-silver-400 hover:text-warmwhite hover:bg-charcoal-600 transition-colors"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
              />
            </svg>
            Back to Site
          </Link>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 space-y-1">
          {sidebarLinks.map((link) => (
            <NavLink key={link.to} to={link.to} className={linkClass}>
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d={link.icon}
                />
              </svg>
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div className="p-4 border-t border-charcoal-600">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-8 h-8 rounded-full bg-cobalt/20 flex items-center justify-center text-cobalt-300 text-sm font-medium">
              {user?.name?.charAt(0) || "U"}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-warmwhite truncate">
                {user?.name}
              </p>
              <p className="text-xs text-silver-500 truncate">{user?.phone}</p>
            </div>
          </div>
          <button
            onClick={logout}
            className="w-full text-left px-4 py-2 text-sm text-silver-400 hover:text-red-400 hover:bg-charcoal-600 rounded-md transition-colors"
          >
            Log Out
          </button>
        </div>
      </aside>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-40">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setSidebarOpen(false)}
          />
          {/* flex-col with a scrollable nav and a pinned footer. Previously this
              drawer had NO user block and NO Log Out at all, so a customer on a
              phone could sign in and then had no way to sign out. Audit #54. */}
          <aside className="fixed left-0 top-0 bottom-0 w-64 bg-charcoal-900 z-50 flex flex-col">
            <div className="p-6 flex justify-between items-center flex-shrink-0">
              <Link
                to="/"
                className="flex items-center gap-3"
                onClick={() => setSidebarOpen(false)}
              >
                <img
                  src="/images/logo.png"
                  alt="The Olan Alum-int Ltd"
                  className="h-16 w-auto object-contain"
                />
                <div>
                  <p className="text-warmwhite font-bold text-lg leading-tight">
                    The Olan Alum-int Ltd
                  </p>
                  <p className="text-xs text-silver-500 uppercase tracking-wider">
                    Dream, create, live and inspire
                  </p>
                </div>
              </Link>
              <button
                onClick={() => setSidebarOpen(false)}
                className="text-silver-400"
              >
                <svg
                  className="w-6 h-6"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>
            <div className="px-3 pb-3 flex-shrink-0">
              <Link
                to="/"
                onClick={() => setSidebarOpen(false)}
                className="flex items-center gap-3 px-4 py-2.5 rounded-md text-sm font-medium text-silver-400 hover:text-warmwhite hover:bg-charcoal-600 transition-colors"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.5}
                    d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
                  />
                </svg>
                Back to Site
              </Link>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 space-y-1">
              {sidebarLinks.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  className={linkClass}
                  onClick={() => setSidebarOpen(false)}
                >
                  {link.label}
                </NavLink>
              ))}
            </nav>

            {/* Pinned to the bottom of the drawer and always reachable. */}
            <div className="p-4 border-t border-charcoal-600 flex-shrink-0">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-8 h-8 rounded-full bg-cobalt/20 flex items-center justify-center text-cobalt-300 text-sm font-medium">
                  {user?.name?.charAt(0) || "U"}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-warmwhite truncate">
                    {user?.name}
                  </p>
                  <p className="text-xs text-silver-500 truncate">
                    {user?.phone}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setSidebarOpen(false);
                  logout();
                }}
                className="w-full text-left px-4 py-2 text-sm text-silver-400 hover:text-red-400 hover:bg-charcoal-600 rounded-md transition-colors"
              >
                Log Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main content.
          🔴 min-w-0 IS LOAD-BEARING — see the identical note in AdminLayout.
          Without it this flex item cannot shrink below its widest child, so a
          single wide element pushes the entire column past the viewport and the
          overflow-hidden shell clips it. Audit #55. */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="h-16 bg-charcoal-900/50 border-b border-charcoal-600 flex items-center justify-between px-4 lg:px-8">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 text-silver-400 hover:text-warmwhite"
            >
              <svg
                className="w-6 h-6"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 6h16M4 12h16M4 18h16"
                />
              </svg>
            </button>
            <h1 className="text-lg font-heading font-semibold text-warmwhite">
              Welcome, {user?.name?.split(" ")[0]}
            </h1>
          </div>
          <Link
            to="/"
            className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-silver-400 hover:text-warmwhite hover:bg-charcoal-700 rounded-md transition-colors"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m-9 5L21 5"
              />
            </svg>
            <span className="hidden sm:inline">View Site</span>
          </Link>
        </header>

        {/* Page content — min-h-0 lets this flex child scroll instead of
            growing the shell and pushing the sidebar's footer off-screen. */}
        {/* pb-24 on mobile: the floating WhatsApp button sits bottom-right and
            covered the last card's content — on Order Detail it obscured the
            installer's name and phone number. */}
        <main className="flex-1 min-h-0 overflow-y-auto p-4 pb-24 lg:p-8 lg:pb-8">
          <Outlet />
        </main>
        <WhatsAppButton />
      </div>
    </div>
  );
}
