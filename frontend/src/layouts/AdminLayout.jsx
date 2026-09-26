import { Outlet, NavLink, Link } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "../contexts/AuthContext.jsx";

const adminSidebarLinks = [
  {
    to: "/admin/analytics",
    label: "Analytics",
    icon: "M9 19v-6m6 6V5m6 14v-4M3 19h18M5 19V5a2 2 0 012-2h10a2 2 0 012 2v14",
  },
  {
    to: "/admin/orders",
    label: "Orders",
    icon: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2",
  },
  {
    to: "/admin/bookings",
    label: "Bookings",
    icon: "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z",
  },
  {
    to: "/admin/calendar",
    label: "Calendar",
    icon: "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z",
  },
  {
    to: "/admin/settings",
    label: "Settings",
    icon: "M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37.996.608 2.296.07 2.572-1.065z",
  },
  {
    to: "/admin/gallery",
    label: "Gallery",
    icon: "M4 16l4.5-4.5L12 16l7-7M4 16h16M4 16a2 2 0 112-2h12a2 2 0 112 2v6a2 2 0 11-2 2H6a2 2 0 11-2-2v-6z",
  },
  {
    to: "/admin/products",
    label: "Products",
    icon: "M3 7h18M3 11h18M3 15h18M3 19h18M9 7v10M15 7v10",
  },
  {
    to: "/admin/technicians",
    label: "Technicians",
    icon: "M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z",
  },
  {
    to: "/admin/admins",
    label: "Administrators",
    icon: "M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z",
  },
  {
    to: "/admin/account/profile",
    label: "My Profile",
    icon: "M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z",
  },
  {
    to: "/admin/account/security",
    label: "Security",
    icon: "M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z",
  },
];

export default function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, logout } = useAuth();

  const linkClass = ({ isActive }) =>
    `flex items-center gap-3 px-4 py-2.5 rounded-md text-sm font-medium transition-colors ${
      isActive
        ? "bg-cobalt/20 text-cobalt-300"
        : "text-silver-400 hover:text-warmwhite hover:bg-charcoal-600"
    }`;

  return (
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
          {adminSidebarLinks.map((link) => (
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
              {user?.name?.charAt(0) || "A"}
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
          {/* flex-col with a scrollable nav and a pinned footer. This drawer had
              NO user block and NO Log Out, and no scrolling — so with eleven
              links the lower ones were unreachable on a short screen and an
              admin on a phone could not sign out. Audit #54. */}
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
              {adminSidebarLinks.map((link) => (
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
                  {user?.name?.charAt(0) || "A"}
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
          🔴 min-w-0 IS LOAD-BEARING. This is a flex item in a row container, and
          a flex item's `min-width` defaults to `auto` — meaning it refuses to
          shrink below the widest thing inside it. One <select> or long string
          therefore pushed this whole column wider than the screen, and because
          the shell is overflow-hidden the excess was clipped rather than
          scrollable: cards appeared cut off at the right edge on every page.
          The horizontal counterpart of the min-h-0 below. Audit #55. */}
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
              Admin Dashboard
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

        {/* Page content */}
        <main className="flex-1 min-h-0 overflow-y-auto p-4 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
