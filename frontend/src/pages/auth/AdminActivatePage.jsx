import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { adminApi } from "../../services/api.js";
import { activateAdminSchema } from "../../utils/validation.js";
import LoadingSpinner from "../../components/LoadingSpinner.jsx";

/**
 * Public admin activation page — reached via the invite link
 * generated at /admin/invite (backend builds it as
 * `${FRONTEND_URL}/admin/activate/<token>`).
 *
 * Validates the token first, then lets the invited person set a password,
 * which creates their admin account.
 */
export default function AdminActivatePage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  const {
    data: inviteResponse,
    isLoading,
    isError,
    error: validationError,
  } = useQuery({
    queryKey: ["admin-invite", token],
    queryFn: () => adminApi.validateInvite(token),
    enabled: !!token,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const invite = inviteResponse?.data?.data;

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(activateAdminSchema),
    defaultValues: { password: "", confirm_password: "" },
  });

  const onSubmit = async (data) => {
    setSubmitting(true);
    try {
      await adminApi.activateInvite(token, { password: data.password });
      toast.success("Admin account created. Please log in.");
      navigate("/auth/login");
    } catch (err) {
      const message =
        err.response?.data?.message ||
        "Activation failed. The link may have expired or already been used.";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  // ---------- Loading ----------
  if (isLoading) {
    return (
      <div className="card text-center py-12">
        <div className="flex justify-center mb-4">
          <LoadingSpinner />
        </div>
        <p className="text-silver-400">Checking your invite…</p>
      </div>
    );
  }

  // ---------- Invalid / expired / used ----------
  if (isError || !invite) {
    const message =
      validationError?.response?.data?.message ||
      "This invite link is invalid, expired, or has already been used.";

    return (
      <div className="card text-center py-10">
        <h2 className="text-2xl font-heading font-bold text-warmwhite mb-3">
          Invite Not Valid
        </h2>
        <p className="text-sm text-red-400 mb-6">{message}</p>
        <p className="text-sm text-silver-400 mb-6">
          Ask an existing administrator to send you a new invite link.
        </p>
        <Link to="/" className="btn-primary inline-block">
          Back to Home
        </Link>
      </div>
    );
  }

  // ---------- Valid invite — set password ----------
  return (
    <div className="card">
      <h2 className="text-2xl font-heading font-bold text-warmwhite mb-2">
        Activate Admin Account
      </h2>
      <p className="text-sm text-silver-400 mb-8">
        Welcome, <span className="text-warmwhite">{invite.invited_name}</span>.
        Set a password to finish creating your administrator account for{" "}
        <span className="text-warmwhite">{invite.invited_email}</span>.
      </p>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <div>
          <label htmlFor="password" className="input-label">
            Password
          </label>
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            placeholder="Min 8 chars, uppercase, lowercase, digit"
            className="input-field"
            {...register("password")}
          />
          {errors.password && (
            <p className="input-error">{errors.password.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="confirm_password" className="input-label">
            Confirm Password
          </label>
          <input
            id="confirm_password"
            type="password"
            autoComplete="new-password"
            placeholder="Re-enter your password"
            className="input-field"
            {...register("confirm_password")}
          />
          {errors.confirm_password && (
            <p className="input-error">{errors.confirm_password.message}</p>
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
            "Activate Account"
          )}
        </button>
      </form>

      <p className="mt-6 text-center">
        <Link
          to="/auth/login"
          className="text-sm text-silver-400 hover:text-warmwhite"
        >
          Already have an account? Log in
        </Link>
      </p>
    </div>
  );
}
