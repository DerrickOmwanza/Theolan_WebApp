import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import toast from "react-hot-toast";
import { useAuth } from "../../contexts/AuthContext.jsx";
import { profileApi } from "../../services/api.js";
import {
  profileSchema,
  requestPhoneChangeSchema,
  confirmPhoneChangeSchema,
} from "../../utils/validation.js";
import LoadingSpinner from "../../components/LoadingSpinner.jsx";
import CountryPhoneInput from "../../components/CountryPhoneInput.jsx";
import PasswordInput from "../../components/PasswordInput.jsx";

// ============================================================
// Phone change — two steps: request an OTP, then confirm it
// ============================================================

function PhoneChangeSection({ currentPhone }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  // 'idle' -> 'requesting' (form open) -> 'verifying' (code sent)
  const [stage, setStage] = useState("idle");
  const [pendingPhone, setPendingPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const requestForm = useForm({
    resolver: zodResolver(requestPhoneChangeSchema),
    defaultValues: { new_phone: "+254", current_password: "" },
  });

  const confirmForm = useForm({
    resolver: zodResolver(confirmPhoneChangeSchema),
    defaultValues: { code: "" },
  });

  const reset = () => {
    setStage("idle");
    setPendingPhone("");
    requestForm.reset();
    confirmForm.reset();
  };

  const onRequest = async (data) => {
    setSubmitting(true);
    try {
      const response = await profileApi.requestPhoneChange({
        new_phone: data.new_phone,
        current_password: data.current_password,
      });
      setPendingPhone(response.data?.data?.new_phone || data.new_phone);
      setStage("verifying");
      toast.success(response.data?.message || "Verification code sent");
    } catch (err) {
      toast.error(
        err.response?.data?.message ||
          "Could not send the verification code. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const onConfirm = async (data) => {
    setSubmitting(true);
    try {
      await profileApi.confirmPhoneChange({
        new_phone: pendingPhone,
        code: data.code,
      });
      toast.success("Phone number updated. Please log in with your new number.");
      // The login identifier changed and the backend revoked every session —
      // clear local auth state to match, rather than leaving a dead session.
      await logout();
      navigate("/auth/login");
    } catch (err) {
      toast.error(
        err.response?.data?.message ||
          "Verification failed. Check the code and try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <label htmlFor="phone" className="input-label">
        Phone Number
      </label>
      <input
        id="phone"
        type="tel"
        className="input-field opacity-60 cursor-not-allowed"
        value={currentPhone || ""}
        disabled
      />

      {stage === "idle" && (
        <div className="mt-2 flex items-center justify-between gap-3">
          <p className="text-xs text-silver-500">
            You log in with this number, so changing it needs verification.
          </p>
          <button
            type="button"
            onClick={() => setStage("requesting")}
            className="text-sm font-medium text-cobalt-300 hover:text-cobalt whitespace-nowrap"
          >
            Change
          </button>
        </div>
      )}

      {/* ---------- Step 1: new number + current password ---------- */}
      {stage === "requesting" && (
        <div className="mt-4 p-4 rounded-md bg-charcoal-700/50 border border-charcoal-600 space-y-4">
          <p className="text-sm text-silver-400">
            We&apos;ll send a 6-digit code to the new number to confirm you can
            receive messages on it.
          </p>

          <div>
            <label htmlFor="new_phone" className="input-label">
              New Phone Number
            </label>
            <Controller
              name="new_phone"
              control={requestForm.control}
              render={({ field }) => (
                <CountryPhoneInput
                  id="new_phone"
                  value={field.value}
                  onChange={field.onChange}
                  error={requestForm.formState.errors.new_phone?.message}
                  placeholder="712345678"
                />
              )}
            />
          </div>

          <div>
            <label htmlFor="current_password" className="input-label">
              Current Password
            </label>
            <PasswordInput
              id="current_password"
              autoComplete="current-password"
              placeholder="Confirm it's you"
              {...requestForm.register("current_password")}
            />
            {requestForm.formState.errors.current_password && (
              <p className="input-error">
                {requestForm.formState.errors.current_password.message}
              </p>
            )}
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={requestForm.handleSubmit(onRequest)}
              className="btn-primary"
            >
              {submitting ? (
                <LoadingSpinner size="sm" className="text-white" />
              ) : (
                "Send Verification Code"
              )}
            </button>
            <button
              type="button"
              onClick={reset}
              className="px-4 py-2 text-sm text-silver-400 hover:text-warmwhite"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* ---------- Step 2: enter the code ---------- */}
      {stage === "verifying" && (
        <div className="mt-4 p-4 rounded-md bg-charcoal-700/50 border border-cobalt/40 space-y-4">
          <p className="text-sm text-silver-400">
            Enter the 6-digit code sent to{" "}
            <span className="text-warmwhite">{pendingPhone}</span>. You&apos;ll be
            signed out once it&apos;s confirmed.
          </p>

          <div>
            <label htmlFor="code" className="input-label">
              Verification Code
            </label>
            <input
              id="code"
              type="text"
              inputMode="numeric"
              maxLength={6}
              autoComplete="one-time-code"
              className="input-field font-mono tracking-widest"
              placeholder="123456"
              {...confirmForm.register("code")}
            />
            {confirmForm.formState.errors.code && (
              <p className="input-error">
                {confirmForm.formState.errors.code.message}
              </p>
            )}
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={confirmForm.handleSubmit(onConfirm)}
              className="btn-primary"
            >
              {submitting ? (
                <LoadingSpinner size="sm" className="text-white" />
              ) : (
                "Verify & Update"
              )}
            </button>
            <button
              type="button"
              onClick={reset}
              className="px-4 py-2 text-sm text-silver-400 hover:text-warmwhite"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// Profile page
// ============================================================

export default function ProfilePage() {
  const { user, updateProfile } = useAuth();

  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user?.name || "",
      email: user?.email || "",
      // Consent withdrawal (Data Protection Act 2019). The backend has accepted
      // this since the beginning and the profile API returns it, but no UI ever
      // exposed it — so a customer who agreed to SMS at signup had no way to
      // change their mind. Audit #60.
      notification_preference: user?.notification_preference || "sms",
    },
  });

  const onSubmit = async (data) => {
    try {
      await updateProfile(data);
      toast.success("Profile updated successfully");
    } catch (err) {
      const message =
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        "Failed to update profile";
      toast.error(message);
    }
  };

  return (
    <div className="max-w-2xl">
      <h2 className="text-3xl font-heading font-bold text-warmwhite mb-2">
        Profile
      </h2>
      <p className="text-silver-400 mb-8">Manage your personal information</p>

      <div className="card">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          <div>
            <label htmlFor="name" className="input-label">
              Full Name
            </label>
            <input
              id="name"
              type="text"
              className="input-field"
              {...register("name")}
            />
            {errors.name && <p className="input-error">{errors.name.message}</p>}
          </div>

          <div>
            <label htmlFor="email" className="input-label">
              Email Address
            </label>
            <input
              id="email"
              type="email"
              className="input-field"
              placeholder="Optional"
              {...register("email")}
            />
            {errors.email && (
              <p className="input-error">{errors.email.message}</p>
            )}
          </div>

          {/* How we contact you — the customer's right to change or withdraw
              consent for a communication channel (DPA 2019). */}
          <div>
            <label htmlFor="notification_preference" className="input-label">
              How should we contact you?
            </label>
            <select
              id="notification_preference"
              className="input-field"
              {...register("notification_preference")}
            >
              <option value="sms">SMS</option>
              <option value="email">Email</option>
            </select>
            <p className="mt-1 text-xs text-silver-500">
              Used for booking confirmations, payment receipts and installation
              updates. If a message cannot be delivered by SMS we will email you
              instead, so you are never left without confirmation.
            </p>
          </div>

          {isDirty && (
            <button type="submit" className="btn-primary">
              Save Changes
            </button>
          )}
        </form>

        {/* Phone lives outside the name/email form: it has its own two-step
            flow and its own submit, and nesting forms is invalid HTML. */}
        <div className="mt-6 pt-6 border-t border-charcoal-600">
          <PhoneChangeSection currentPhone={user?.phone} />
        </div>
      </div>
    </div>
  );
}
