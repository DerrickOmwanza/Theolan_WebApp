import { Suspense, lazy } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "./contexts/AuthContext.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";

// ============================================================
// Code splitting
// ============================================================
// The whole app used to ship as one bundle, so EVERY customer downloaded the
// entire admin dashboard — orders management, analytics, gallery admin,
// technician management — despite never being able to open it. On a Kenyan
// mobile connection that is wasted time on first load.
//
// Admin pages and the admin layout are now lazy-loaded: their code is fetched
// only when an admin actually navigates to /admin/*. Customer-facing pages stay
// eagerly imported, because splitting those would add a network round-trip to
// the paths people use most.
//
// Anything lazy MUST render inside <Suspense>, or React throws. The single
// boundary below covers every route.

// Layouts
import PublicLayout from "./layouts/PublicLayout.jsx";
import AuthLayout from "./layouts/AuthLayout.jsx";
import ClientLayout from "./layouts/ClientLayout.jsx";
const AdminLayout = lazy(() => import("./layouts/AdminLayout.jsx"));

// Auth Pages
import LoginPage from "./pages/auth/LoginPage.jsx";
import SignupPage from "./pages/auth/SignupPage.jsx";
import OtpPage from "./pages/auth/OtpPage.jsx";
import ForgotPasswordPage from "./pages/auth/ForgotPasswordPage.jsx";
import ResetPasswordPage from "./pages/auth/ResetPasswordPage.jsx";
import AdminActivatePage from "./pages/auth/AdminActivatePage.jsx";

// Account Pages
import ProfilePage from "./pages/account/ProfilePage.jsx";
import SecurityPage from "./pages/account/SecurityPage.jsx";

// Public Pages
import HomePage from "./pages/HomePage.jsx";
import ProductsPage from "./pages/ProductsPage.jsx";
import GalleryPage from "./pages/GalleryPage.jsx";
import QuotePage from "./pages/QuotePage.jsx";
import BookingPage from "./pages/BookingPage.jsx";
import AboutPage from "./pages/AboutPage.jsx";
import ContactPage from "./pages/ContactPage.jsx";
// Privacy and Terms are lazy — long static text nobody lands on first.

// Client Pages
import OrdersPage from "./pages/OrdersPage.jsx";
import OrderDetailPage from "./pages/OrderDetailPage.jsx";
import BookingsPage from "./pages/BookingsPage.jsx";

// Admin Pages — lazy: never downloaded by customers
const AdminOrdersPage = lazy(() => import("./pages/admin/AdminOrdersPage.jsx"));
const AdminCalendarPage = lazy(() => import("./pages/admin/AdminCalendarPage.jsx"));
const AdminBookingsPage = lazy(() => import("./pages/admin/AdminBookingsPage.jsx"));
const AnalyticsPage = lazy(() => import("./pages/admin/AnalyticsPage.jsx"));
const SettingsPage = lazy(() => import("./pages/admin/SettingsPage.jsx"));
const AdminGalleryPage = lazy(() => import("./pages/admin/AdminGalleryPage.jsx"));
const AdminProductsPage = lazy(() => import("./pages/admin/AdminProductsPage.jsx"));
const AdminAccountsPage = lazy(() => import("./pages/admin/AdminAccountsPage.jsx"));
const AdminTechniciansPage = lazy(() =>
  import("./pages/admin/AdminTechniciansPage.jsx"),
);

// Rarely-visited public pages — safe to split, nobody lands here first.
const PrivacyPolicyPage = lazy(() => import("./pages/PrivacyPolicyPage.jsx"));
const TermsOfServicePage = lazy(() => import("./pages/TermsOfServicePage.jsx"));

// Error Pages
import NotFoundPage from "./pages/NotFoundPage.jsx";
import ForbiddenPage from "./pages/ForbiddenPage.jsx";

export default function App() {
  const { isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-app-screen bg-charcoal-800">
        <div className="animate-spin rounded-full h-12 w-12 border-2 border-cobalt/30 border-t-cobalt" />
      </div>
    );
  }

  return (
    /* Every lazy route must render inside a Suspense boundary or React throws.
       One boundary here covers them all. The fallback matches the auth-loading
       spinner above so a chunk fetch looks like part of the app, not a flash of
       nothing. */
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-app-screen bg-charcoal-800">
          <div className="animate-spin rounded-full h-12 w-12 border-2 border-cobalt/30 border-t-cobalt" />
        </div>
      }
    >
    <Routes>
      {/* ============================== */}
      {/* PUBLIC ROUTES                  */}
      {/* ============================== */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/gallery" element={<GalleryPage />} />
        <Route path="/quote" element={<QuotePage />} />
        <Route path="/booking" element={<BookingPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
        <Route path="/terms-of-service" element={<TermsOfServicePage />} />
      </Route>

      {/* ============================== */}
      {/* AUTH ROUTES                    */}
      {/* ============================== */}
      <Route element={<AuthLayout />}>
        <Route path="/auth/login" element={<LoginPage />} />
        <Route path="/auth/signup" element={<SignupPage />} />
        <Route path="/auth/verify-otp" element={<OtpPage />} />
        <Route path="/auth/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/auth/reset-password" element={<ResetPasswordPage />} />
        {/* Public — invited admins set their password here.
            Path must match the link the backend builds:
            `${FRONTEND_URL}/admin/activate/<token>` */}
        <Route
          path="/admin/activate/:token"
          element={<AdminActivatePage />}
        />
      </Route>

      {/* ============================== */}
      {/* PROTECTED CLIENT ROUTES        */}
      {/* ============================== */}
      <Route
        element={
          <ProtectedRoute allowedRoles={["client"]}>
            <ClientLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/orders" element={<OrdersPage />} />
        <Route path="/orders/:id" element={<OrderDetailPage />} />
        <Route path="/bookings" element={<BookingsPage />} />
        <Route path="/account/profile" element={<ProfilePage />} />
        <Route path="/account/security" element={<SecurityPage />} />
      </Route>

      {/* ============================== */}
      {/* PROTECTED ADMIN ROUTES         */}
      {/* ============================== */}
      <Route
        element={
          <ProtectedRoute allowedRoles={["admin"]}>
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route
          path="/admin"
          element={<Navigate to="/admin/analytics" replace />}
        />
        <Route path="/admin/orders" element={<AdminOrdersPage />} />
        <Route path="/admin/bookings" element={<AdminBookingsPage />} />
        <Route path="/admin/calendar" element={<AdminCalendarPage />} />
        <Route path="/admin/analytics" element={<AnalyticsPage />} />
        <Route path="/admin/settings" element={<SettingsPage />} />
        <Route path="/admin/gallery" element={<AdminGalleryPage />} />
        <Route path="/admin/products" element={<AdminProductsPage />} />
        <Route path="/admin/admins" element={<AdminAccountsPage />} />
        <Route path="/admin/technicians" element={<AdminTechniciansPage />} />
        {/* Admins get their own self-service pages, reusing the same
            components as clients but rendered inside AdminLayout. Without
            these, an admin hitting /account/profile is bounced to /403. */}
        <Route path="/admin/account/profile" element={<ProfilePage />} />
        <Route path="/admin/account/security" element={<SecurityPage />} />
        {/* Old path kept so any existing bookmark still lands somewhere real */}
        <Route
          path="/admin/invite"
          element={<Navigate to="/admin/admins" replace />}
        />
      </Route>

      {/* ============================== */}
      {/* ERROR PAGES                    */}
      {/* ============================== */}
      <Route path="/403" element={<ForbiddenPage />} />
      <Route path="/404" element={<NotFoundPage />} />

      {/* ============================== */}
      {/* FALLBACK                       */}
      {/* ============================== */}
      <Route path="*" element={<Navigate to="/404" replace />} />
    </Routes>
    </Suspense>
  );
}
