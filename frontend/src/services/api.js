import axios from "axios";

// ============================================================
// API Configuration
// ============================================================

// Get API URL from environment, default to backend dev server port
const getApiBaseUrl = () => {
  // Vite injects env vars at build time
  if (
    typeof import.meta !== "undefined" &&
    import.meta.env?.VITE_API_BASE_URL
  ) {
    return import.meta.env.VITE_API_BASE_URL;
  }
  // Development fallback - match backend default
  return "http://localhost:3001/api/v1";
};

const API_BASE_URL = getApiBaseUrl();

console.log("[API] Base URL:", API_BASE_URL);

/**
 * Axios instance configured for The Olan Alum-int Ltd API.
 * Handles JWT token injection and automatic refresh on 401.
 */
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
  headers: {
    "Content-Type": "application/json",
  },
});

// Token storage keys
const TOKEN_KEYS = {
  access: "olan_access_token",
  refresh: "olan_refresh_token",
  user: "olan_user",
};

// ============================================================
// Token Helpers
// ============================================================

export const getAccessToken = () => localStorage.getItem(TOKEN_KEYS.access);
export const getRefreshToken = () => localStorage.getItem(TOKEN_KEYS.refresh);
export const getStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem(TOKEN_KEYS.user));
  } catch {
    return null;
  }
};

export const setTokens = (accessToken, refreshToken) => {
  localStorage.setItem(TOKEN_KEYS.access, accessToken);
  if (refreshToken) {
    localStorage.setItem(TOKEN_KEYS.refresh, refreshToken);
  }
};

export const setUser = (user) => {
  localStorage.setItem(TOKEN_KEYS.user, JSON.stringify(user));
};

export const clearAuth = () => {
  localStorage.removeItem(TOKEN_KEYS.access);
  localStorage.removeItem(TOKEN_KEYS.refresh);
  localStorage.removeItem(TOKEN_KEYS.user);
};

// ============================================================
// Request Interceptor — Inject JWT
// ============================================================

api.interceptors.request.use(
  (config) => {
    const token = getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// ============================================================
// Response Interceptor — Auto-refresh on 401
// ============================================================

let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach(({ resolve, reject }) => {
    if (error) {
      reject(error);
    } else {
      resolve(token);
    }
  });
  failedQueue = [];
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // If 401 and we haven't already retried
    if (error.response?.status === 401 && !originalRequest._retry) {
      const refreshToken = getRefreshToken();

      // Allow 401 on login endpoint to pass through to LoginPage catch block
      // This enables redirecting unverified users to OTP page
      if (
        originalRequest.url === "/auth/login" ||
        originalRequest.url.includes("/auth/login")
      ) {
        clearAuth();
        return Promise.reject(error);
      }

      if (!refreshToken) {
        clearAuth();
        window.location.href = "/auth/login";
        return Promise.reject(error);
      }

      // If already refreshing, queue this request
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return api(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const { data } = await axios.post(
          `${API_BASE_URL}/auth/refresh-token`,
          {
            refresh_token: refreshToken,
          },
        );

        const newAccessToken = data.data.access_token;
        const newRefreshToken = data.data.refresh_token;

        setTokens(newAccessToken, newRefreshToken);
        processQueue(null, newAccessToken);

        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        clearAuth();
        window.location.href = "/auth/login";
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  },
);

// ============================================================
// API Methods — Auth
// ============================================================

export const authApi = {
  signup: (data) => api.post("/auth/signup", data),
  verifyOtp: (data) => api.post("/auth/verify-otp", data),
  // data: { phone, channel? } — channel omitted means "use the user's stored preference"
  resendOTP: (data) => api.post("/auth/resend-otp", data),
  login: (data) => api.post("/auth/login", data),
  refreshToken: (refreshToken) =>
    api.post("/auth/refresh-token", { refresh_token: refreshToken }),
  logout: (refreshToken) =>
    api.post("/auth/logout", { refresh_token: refreshToken }),
  forgotPassword: (data) => api.post("/auth/forgot-password", data),
  resetPassword: (data) => api.post("/auth/reset-password", data),
};

// ============================================================
// API Methods — Bookings
// ============================================================

export const bookingApi = {
  getAvailableSlots: (params) =>
    api.get("/bookings/available-slots", { params }),
  create: (data) => api.post("/bookings", data),
  list: (params) => api.get("/bookings", { params }),
  getById: (id) => api.get(`/bookings/${id}`),
  update: (id, data) => api.patch(`/bookings/${id}`, data),
  adminList: (params) => api.get("/bookings/admin", { params }), // Admin list all
  // Assign the technician attending a site visit. Send null to unassign.
  adminAssignTechnician: (id, technicianId) =>
    api.patch(`/bookings/${id}/technician`, { technician_id: technicianId }),
};

// ============================================================
// API Methods — Technicians (Admin)
// ============================================================
// Admin-only: exposes staff phone numbers, so never called from public pages.
export const technicianApi = {
  // Active only — for assignment dropdowns.
  list: () => api.get("/technicians"),
  // Includes inactive staff — for the management screen, so someone who has
  // left remains visible and can be reactivated.
  listAll: () => api.get("/technicians", { params: { include_inactive: true } }),
  create: (data) => api.post("/technicians", data),
  update: (id, data) => api.patch(`/technicians/${id}`, data),
  // Permanent removal. The API refuses this if they have ever been assigned —
  // deactivate instead, which preserves job history.
  remove: (id) => api.delete(`/technicians/${id}`),
};

// ============================================================
// API Methods — Products & Gallery
// ============================================================

export const productApi = {
  list: (params) => api.get("/products", { params }),
  getGallery: (params) => api.get("/products/gallery", { params }),
  // Admin view: not browser-cached (unlike the public one above) and
  // includes drafts — an admin's own edit/delete is visible immediately, and
  // a draft they saved unpublished actually shows up in their own list.
  adminGetGallery: (params) => api.get("/products/gallery/admin", { params }),
  uploadGallery: (data) => {
    // Handle both FormData (file upload) and JSON (URL upload)
    // For FormData: clear Content-Type so axios can auto-set multipart/form-data with boundary
    // For JSON: use default Content-Type: application/json
    if (data instanceof FormData) {
      // Set Content-Type to undefined to prevent the default 'application/json'
      // This allows axios to automatically set the correct multipart/form-data with boundary
      return api.post("/products/gallery", data, {
        headers: { "Content-Type": undefined }
      });
    }
    return api.post("/products/gallery", data);
  },
  deleteGallery: (id) => api.delete(`/products/gallery/${id}`),
  updateGallery: (id, data) => api.patch(`/products/gallery/${id}`, data),
  // Admin product CRUD
  getAllProducts: (params) => api.get("/products/admin", { params }),
  createProduct: (data) => {
    if (data instanceof FormData) {
      return api.post("/products", data, { headers: { "Content-Type": undefined } });
    }
    return api.post("/products", data);
  },
  updateProduct: (id, data) => {
    if (data instanceof FormData) {
      return api.patch(`/products/${id}`, data, { headers: { "Content-Type": undefined } });
    }
    return api.patch(`/products/${id}`, data);
  },
  deleteProduct: (id) => api.delete(`/products/${id}`),
};

// ============================================================
// API Methods — Quote
// ============================================================

export const quoteApi = {
  calculate: (data) => api.post("/quote", data),
};

// ============================================================
// API Methods — Orders
// ============================================================

export const orderApi = {
  create: (data) => api.post("/orders", data),
  list: (params) => api.get("/orders", { params }),
  getById: (id) => api.get(`/orders/${id}`),
  adminUpdate: (id, data) => api.patch(`/orders/${id}`, data),
  // Official price after the site visit. Deposit defaults to 40% server-side.
  // Only permitted while the order is still 'quoted'.
  adminUpdatePricing: (id, data) => api.patch(`/orders/${id}/pricing`, data),
  // Installation date and/or fitter. Either may be sent independently.
  adminScheduleInstallation: (id, data) =>
    api.patch(`/orders/${id}/installation`, data),
  adminList: (params) => api.get("/orders/admin", { params }),

  // Itemised table on an order (BL-27). Full replace, not a partial update.
  adminListLineItems: (orderId) => api.get(`/orders/${orderId}/line-items`),
  adminReplaceLineItems: (orderId, items) =>
    api.put(`/orders/${orderId}/line-items`, { items }),

  // Generated quotation / invoice / receipt.
  adminListDocuments: (orderId) => api.get(`/orders/${orderId}/documents`),
  adminGenerateDocument: (orderId, data) =>
    api.post(`/orders/${orderId}/documents`, data),
  adminVoidDocument: (orderId, documentId) =>
    api.patch(`/orders/${orderId}/documents/${documentId}`, { status: "void" }),
  // Auth is header-based (JWT), so a plain <a href> can't carry it — fetch as
  // a blob through the authenticated axios instance instead.
  adminDownloadDocumentPdf: (orderId, documentId) =>
    api.get(`/orders/${orderId}/documents/${documentId}/pdf`, {
      responseType: "blob",
    }),
  // Email the PDF to the customer as an attachment and mark it delivered.
  adminSendDocument: (orderId, documentId) =>
    api.post(`/orders/${orderId}/documents/${documentId}/send`),

  // Customer's own view — only documents actually delivered (sent/accepted).
  getMyDocuments: (orderId) => api.get(`/orders/${orderId}/my-documents`),
  downloadMyDocumentPdf: (orderId, documentId) =>
    api.get(`/orders/${orderId}/my-documents/${documentId}/pdf`, {
      responseType: "blob",
    }),
};

// ============================================================
// API Methods — Payments
// ============================================================

export const paymentApi = {
  initiateSTK: (data) => api.post("/payments/initiate-stk", data),
  getPaymentStatus: (checkoutRequestId) =>
    api.get(`/payments/status/${checkoutRequestId}`),
  // Admin records a payment received outside the app: bank transfer, cheque,
  // cash, or a paybill payment made directly rather than through STK push.
  recordManual: (data) => api.post("/payments/manual", data),
  // Admin: inspect and reverse payments against an order (bounced cheque,
  // dispute, M-Pesa reversal). Reversal keeps the record and marks it reversed.
  listForOrder: (orderId) => api.get(`/payments/order/${orderId}`),
  reverse: (paymentId, data) => api.post(`/payments/${paymentId}/reverse`, data),
};

// ============================================================
// API Methods — Analytics (Admin)
// ============================================================

export const analyticsApi = {
  getRevenue: () => api.get("/admin/analytics/revenue"),
  getBookings: () => api.get("/admin/analytics/bookings"),
  getOrders: () => api.get("/admin/analytics/orders"),
  getDashboard: () => api.get("/admin/analytics/dashboard"),
};

// ============================================================
// API Methods — Admin Invites
// ============================================================

export const adminApi = {
  // Admin-only: create an invite, returns { invite_link, expires_at, ... }
  createInvite: (data) => api.post("/admin/invite", data),
  // Public: validate an invite token before showing the activation form
  validateInvite: (token) => api.get(`/admin/invite/${token}`),
  // Public: set password and create the admin account
  activateInvite: (token, data) =>
    api.post(`/admin/invite/${token}/activate`, data),
  // Admin-only: management
  listAdmins: () => api.get("/admin/admins"),
  setAdminStatus: (id, isActive) =>
    api.patch(`/admin/admins/${id}/status`, { is_active: isActive }),
  listInvites: () => api.get("/admin/invites"),
  revokeInvite: (id) => api.delete(`/admin/invites/${id}`),
};

// ============================================================
// API Methods — Settings (Admin)
// ============================================================

export const settingsApi = {
  get: () => api.get("/admin/settings"),
  update: (data) => api.put("/admin/settings", data),
};

// ============================================================
// API Methods — Contact
// ============================================================

export const contactApi = {
  create: (data) => api.post("/contact", data),
};

// ============================================================
// API Methods — Profile & Security
// ============================================================

export const profileApi = {
  update: (data) => api.patch("/profile/me", data),
  changePassword: (data) => api.post("/profile/change-password", data),
  // Phone change is two-step: OTP to the new number, then confirm.
  requestPhoneChange: (data) => api.post("/profile/phone/request", data),
  confirmPhoneChange: (data) => api.post("/profile/phone/confirm", data),
};

export default api;
