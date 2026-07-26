import { useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { useAuth } from "../../contexts/AuthContext.jsx";
import { adminApi } from "../../services/api.js";
import { inviteAdminSchema } from "../../utils/validation.js";
import LoadingSpinner from "../../components/LoadingSpinner.jsx";
import CountryPhoneInput from "../../components/CountryPhoneInput.jsx";

/**
 * Copy text to clipboard.
 * navigator.clipboard is only available in secure contexts (https/localhost),
 * so fall back to a hidden textarea + execCommand elsewhere.
 */
async function copyToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  try {
    document.execCommand("copy");
  } finally {
    document.body.removeChild(textarea);
  }
}

function formatExpiry(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-KE", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function AdminInvitePage() {
  const { user } = useAuth();
  const [invite, setInvite] = useState(null);
  const [copied, setCopied] = useState(false);

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(inviteAdminSchema),
    defaultValues: {
      invited_name: "",
      invited_phone: "+254",
      invited_email: "",
    },
  });

  const inviteMutation = useMutation({
    mutationFn: (data) => adminApi.createInvite(data),
    onSuccess: (response) => {
      const payload = response?.data?.data;
      if (!payload?.invite_link) {
        toast.error("Invite created but no link was returned. Please retry.");
        return;
      }
      setInvite(payload);
      setCopied(false);
      reset();
      toast.success("Invite created — copy the link below and share it.");
    },
    onError: (error) => {
      const message =
        error.response?.data?.message ||
        "Failed to create invite. Please try again.";
      toast.error(message);
    },
  });

  const onSubmit = (data) => inviteMutation.mutate(data);

  const handleCopy = async () => {
    try {
      await copyToClipboard(invite.invite_link);
      setCopied(true);
      toast.success("Invite link copied");
      setTimeout(() => setCopied(false), 3000);
    } catch {
      toast.error("Could not copy automatically — select the link and copy it.");
    }
  };

  if (!user || user.role !== "admin") {
    return (
      <div className="card text-center py-12">
        <p className="text-silver-400">Admin access required</p>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-2xl">
      {/* Header */}
      <div>
        <h2 className="text-3xl font-heading font-bold text-warmwhite mb-2">
          Invite Admin
        </h2>
        <p className="text-silver-400">
          Create a one-time invite link for a new administrator. The link is
          valid for 48 hours and can only be used once.
        </p>
      </div>

      {/* Invite form */}
      <div className="card">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          <div>
            <label htmlFor="invited_name" className="input-label">
              Full Name
            </label>
            <input
              id="invited_name"
              type="text"
              placeholder="e.g. Jane Wanjiru"
              className="input-field"
              {...register("invited_name")}
            />
            {errors.invited_name && (
              <p className="input-error">{errors.invited_name.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="invited_phone" className="input-label">
              Phone Number
            </label>
            <Controller
              name="invited_phone"
              control={control}
              render={({ field }) => (
                <CountryPhoneInput
                  id="invited_phone"
                  value={field.value}
                  onChange={field.onChange}
                  error={errors.invited_phone?.message}
                  placeholder="712345678"
                />
              )}
            />
            <p className="mt-1 text-xs text-silver-500">
              This becomes their login phone number — it must not already belong
              to an existing account.
            </p>
          </div>

          <div>
            <label htmlFor="invited_email" className="input-label">
              Email Address
            </label>
            <input
              id="invited_email"
              type="email"
              placeholder="name@example.com"
              className="input-field"
              {...register("invited_email")}
            />
            {errors.invited_email && (
              <p className="input-error">{errors.invited_email.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={inviteMutation.isPending}
            className="btn-primary w-full sm:w-auto"
          >
            {inviteMutation.isPending ? (
              <LoadingSpinner size="sm" className="text-white" />
            ) : (
              "Create Invite Link"
            )}
          </button>
        </form>
      </div>

      {/* Generated link */}
      {invite && (
        <div className="card border border-cobalt/40">
          <h3 className="text-lg font-semibold text-warmwhite mb-1">
            Invite link for {invite.invited_name}
          </h3>
          <p className="text-sm text-silver-400 mb-4">
            Send this link to {invite.invited_email} yourself — it is not
            emailed automatically.
            {formatExpiry(invite.expires_at) && (
              <>
                {" "}
                It expires on{" "}
                <span className="text-warmwhite">
                  {formatExpiry(invite.expires_at)}
                </span>
                .
              </>
            )}
          </p>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              readOnly
              value={invite.invite_link}
              onFocus={(e) => e.target.select()}
              className="input-field flex-1 font-mono text-xs"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="btn-primary whitespace-nowrap"
            >
              {copied ? "Copied!" : "Copy Link"}
            </button>
          </div>

          <p className="mt-4 text-xs text-silver-500">
            Anyone with this link can create an admin account until it is used
            or expires. Share it privately.
          </p>
        </div>
      )}
    </div>
  );
}
