import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import toast from "react-hot-toast";
import { useAuth } from "../../contexts/AuthContext.jsx";
import { loginSchema } from "../../utils/validation.js";
import LoadingSpinner from "../../components/LoadingSpinner.jsx";
import CountryPhoneInput from "../../components/CountryPhoneInput.jsx";
import PasswordInput from "../../components/PasswordInput.jsx";

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { phone: "", password: "" },
  });

  const onSubmit = async (data) => {
    setSubmitting(true);
    try {
      const result = await login(data.phone, data.password);
      const userData = result.data?.user;
      const userRole = userData?.role;

      toast.success("Welcome back!");

      const defaultRedirect =
        userRole === "admin" ? "/admin/analytics" : "/orders";

      // `from` is wherever ProtectedRoute bounced this browser to login from.
      // It must only be honoured if the role that just logged in can actually
      // reach it — client routes are allowedRoles ["client"] and admin routes
      // ["admin"], with no overlap.
      //
      // 🔴 Previously `from` was used unconditionally, so switching accounts
      // ALWAYS landed on 403: log out of admin (from = /admin/...), log in as a
      // customer, and login redirected straight back to the admin page the
      // customer cannot open. The session was perfectly valid — only the
      // destination was wrong, which is why "Back to Home" then worked fine.
      // 🔴 Callers send `from` in THREE different shapes, and this line used to
      // understand only one of them, so the other two silently fell through to
      // the default redirect:
      //   - ProtectedRoute:  state={{ from: location }}   → object, worked
      //   - QuotePage:       state={{ from: '/quote' }}   → string, `.pathname`
      //                      is undefined, so it was dropped
      //   - BookingPage:     "?redirect=/booking"         → never read at all
      // The effect was that a customer who filled in the whole quote form, hit
      // "Request Quote" and was asked to log in landed on their dashboard
      // instead of back on the quote — the two highest-intent paths in the app.
      // Accept all three shapes here so no caller can quietly lose a customer.
      const rawFrom = location.state?.from;
      const candidate =
        (typeof rawFrom === "string" ? rawFrom : rawFrom?.pathname) ||
        new URLSearchParams(location.search).get("redirect") ||
        undefined;

      // `?redirect=` comes from the URL, so it is attacker-controllable: a link
      // like /auth/login?redirect=//evil.com would bounce a freshly
      // authenticated customer off-site. Only ever honour an internal path —
      // one leading slash, and never "//" (protocol-relative) or a scheme.
      // Also reject a leading backslash ("/\evil.com" or "\\evil.com") —
      // browsers normalise backslashes to forward slashes in a URL, which is
      // the exact bypass named in react-router's own open-redirect advisory
      // (GHSA-wrjc-x8rr-h8h6); this guard doesn't depend on that library
      // patch to hold.
      const isInternalPath =
        typeof candidate === "string" &&
        candidate.startsWith("/") &&
        !candidate.startsWith("//") &&
        !candidate.includes("\\");
      const from = isInternalPath ? candidate : undefined;

      const fromIsAdminArea = from?.startsWith("/admin");
      const fromSuitsRole =
        from && (userRole === "admin" ? fromIsAdminArea : !fromIsAdminArea);

      navigate(fromSuitsRole ? from : defaultRedirect, { replace: true });
    } catch (err) {
      let msg = "Login failed. Please try again.";
      const errorMessage = err?.response?.data?.message || err?.message || "";

      // Check if phone number is not verified - redirect to OTP verification page
      if (errorMessage.toLowerCase().includes("phone number not verified")) {
        toast.error("Please verify your phone number to login.");
        // Redirect to OTP verification page with phone number
        navigate("/auth/verify-otp", {
          state: { phone: data.phone },
          replace: true,
        });
        return;
      }

      msg = errorMessage;
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="card">
      <h2 className="text-2xl font-heading font-bold text-warmwhite mb-2">
        Welcome Back
      </h2>
      <p className="text-sm text-silver-400 mb-8">
        Log in to your The Olan Alum-int Ltd account
      </p>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <div>
          <label htmlFor="phone" className="input-label">
            Phone Number
          </label>
          <Controller
            name="phone"
            control={control}
            render={({ field }) => (
              <CountryPhoneInput
                id="phone"
                value={field.value}
                onChange={field.onChange}
                error={errors.phone?.message}
                placeholder="712345678"
              />
            )}
          />
        </div>

        <div>
          <div className="flex justify-between items-center mb-1.5">
            <label htmlFor="password" className="input-label !mb-0">
              Password
            </label>
            <Link
              to="/auth/forgot-password"
              className="text-xs text-cobalt-400 hover:text-cobalt-300"
            >
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            {...register("password")}
          />
          {errors.password && (
            <p className="input-error">{errors.password.message}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="btn-primary w-full"
        >
          {submitting ? (
            <LoadingSpinner size="sm" className="text-white" />
          ) : (
            "Log In"
          )}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-silver-400">
        Don&apos;t have an account?{" "}
        <Link
          to="/auth/signup"
          className="text-cobalt-400 hover:text-cobalt-300 font-medium"
        >
          Sign Up
        </Link>
      </p>
    </div>
  );
}
