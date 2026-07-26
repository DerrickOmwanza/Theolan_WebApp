import { useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { useAuth } from "../../contexts/AuthContext.jsx";
import { adminApi } from "../../services/api.js";
import { inviteAdminSchema } from "../../utils/validation.js";
import LoadingSpinner from "../../components/LoadingSpinner.jsx";
import CountryPhoneInput from "../../components/CountryPhoneInput.jsx";

// ============================================================
// Helpers
// ============================================================

/**
 * navigator.clipboard only exists in secure contexts (https/localhost),
 * so fall back to a hidden textarea elsewhere.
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

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-KE", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

const STATUS_STYLES = {
  pending: "bg-cobalt/20 text-cobalt-300",
  activated: "bg-green-500/20 text-green-400",
  expired: "bg-charcoal-600 text-silver-400",
};

function StatusBadge({ status }) {
  return (
    <span
      className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
        STATUS_STYLES[status] || STATUS_STYLES.expired
      }`}
    >
      {status}
    </span>
  );
}

// ============================================================
// Invite form
// ============================================================

function InviteForm({ onInviteCreated }) {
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
      onInviteCreated(payload);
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

  return (
    <form
      onSubmit={handleSubmit((data) => inviteMutation.mutate(data))}
      className="space-y-5"
    >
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
          This becomes their login phone number — it must not already belong to
          an existing account.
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
  );
}

// ============================================================
// Administrators page
// ============================================================

export default function AdminAccountsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [newInvite, setNewInvite] = useState(null);
  const [copied, setCopied] = useState(false);

  const isAdmin = !!user && user.role === "admin";

  const {
    data: adminsData,
    isLoading: adminsLoading,
    isError: adminsError,
  } = useQuery({
    queryKey: ["admin-accounts"],
    queryFn: () => adminApi.listAdmins(),
    enabled: isAdmin,
  });

  const {
    data: invitesData,
    isLoading: invitesLoading,
    isError: invitesError,
  } = useQuery({
    queryKey: ["admin-invites-list"],
    queryFn: () => adminApi.listInvites(),
    enabled: isAdmin,
  });

  const admins = adminsData?.data?.data?.admins || [];
  const activeCount = adminsData?.data?.data?.active_count ?? 0;
  const currentAdminId = adminsData?.data?.data?.current_admin_id;
  const invites = invitesData?.data?.data?.invites || [];

  const statusMutation = useMutation({
    mutationFn: ({ id, isActive }) => adminApi.setAdminStatus(id, isActive),
    onSuccess: (response) => {
      toast.success(response?.data?.message || "Admin updated");
      queryClient.invalidateQueries({ queryKey: ["admin-accounts"] });
    },
    onError: (error) => {
      toast.error(
        error.response?.data?.message || "Could not update that admin",
      );
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (id) => adminApi.revokeInvite(id),
    onSuccess: (response) => {
      toast.success(response?.data?.message || "Invite revoked");
      queryClient.invalidateQueries({ queryKey: ["admin-invites-list"] });
    },
    onError: (error) => {
      toast.error(
        error.response?.data?.message || "Could not revoke that invite",
      );
    },
  });

  const handleToggleStatus = (admin) => {
    const action = admin.is_active ? "Deactivate" : "Reactivate";
    const warning = admin.is_active
      ? "\n\nThey will be signed out immediately and will not be able to log in until reactivated."
      : "";
    if (confirm(`${action} ${admin.name}?${warning}`)) {
      statusMutation.mutate({ id: admin.id, isActive: !admin.is_active });
    }
  };

  const handleRevoke = (invite) => {
    if (
      confirm(
        `Revoke the invite for ${invite.invited_name}?\n\nTheir activation link will stop working immediately.`,
      )
    ) {
      revokeMutation.mutate(invite.id);
    }
  };

  const handleCopy = async () => {
    try {
      await copyToClipboard(newInvite.invite_link);
      setCopied(true);
      toast.success("Invite link copied");
      setTimeout(() => setCopied(false), 3000);
    } catch {
      toast.error("Could not copy automatically — select the link and copy it.");
    }
  };

  const handleInviteCreated = (payload) => {
    setNewInvite(payload);
    setCopied(false);
    queryClient.invalidateQueries({ queryKey: ["admin-invites-list"] });
  };

  if (!isAdmin) {
    return (
      <div className="card text-center py-12">
        <p className="text-silver-400">Admin access required</p>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-4xl">
      {/* Header */}
      <div>
        <h2 className="text-3xl font-heading font-bold text-warmwhite mb-2">
          Administrators
        </h2>
        <p className="text-silver-400">
          Manage who has admin access and invite new administrators.
        </p>
      </div>

      {/* ---------- Existing admins ---------- */}
      <div className="card">
        <h3 className="text-lg font-semibold text-warmwhite mb-4">
          Admin Accounts{" "}
          <span className="text-sm font-normal text-silver-500">
            ({activeCount} active)
          </span>
        </h3>

        {adminsLoading ? (
          <div className="flex justify-center py-8">
            <LoadingSpinner />
          </div>
        ) : adminsError ? (
          <p className="text-red-400 py-4">
            Failed to load admin accounts. Please refresh.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-silver-500 border-b border-charcoal-600">
                  <th className="pb-2 pr-4 font-medium">Name</th>
                  <th className="pb-2 pr-4 font-medium">Phone</th>
                  <th className="pb-2 pr-4 font-medium">Last Login</th>
                  <th className="pb-2 pr-4 font-medium">Status</th>
                  <th className="pb-2 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {admins.map((admin) => {
                  const isSelf = admin.id === currentAdminId;
                  const isLastActive = admin.is_active && activeCount <= 1;
                  const blocked = isSelf || isLastActive;

                  return (
                    <tr
                      key={admin.id}
                      className="border-b border-charcoal-700 last:border-0"
                    >
                      <td className="py-3 pr-4">
                        <span className="text-warmwhite">{admin.name}</span>
                        {isSelf && (
                          <span className="ml-2 text-xs text-cobalt-300">
                            (you)
                          </span>
                        )}
                        <div className="text-xs text-silver-500">
                          {admin.email}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-silver-400">
                        {admin.phone}
                      </td>
                      <td className="py-3 pr-4 text-silver-400">
                        {formatDate(admin.last_login_at)}
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
                            admin.is_active
                              ? "bg-green-500/20 text-green-400"
                              : "bg-red-500/20 text-red-400"
                          }`}
                        >
                          {admin.is_active ? "active" : "deactivated"}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(admin)}
                          disabled={blocked || statusMutation.isPending}
                          title={
                            isSelf
                              ? "You cannot change your own status"
                              : isLastActive
                                ? "This is the last active admin — deactivating it would lock everyone out"
                                : undefined
                          }
                          className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                            blocked
                              ? "text-silver-600 cursor-not-allowed"
                              : admin.is_active
                                ? "text-red-400 hover:bg-charcoal-600"
                                : "text-green-400 hover:bg-charcoal-600"
                          }`}
                        >
                          {admin.is_active ? "Deactivate" : "Reactivate"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ---------- Invites ---------- */}
      <div className="card">
        <h3 className="text-lg font-semibold text-warmwhite mb-4">
          Invites
          <span className="ml-2 text-sm font-normal text-silver-500">
            (most recent 25)
          </span>
        </h3>

        {invitesLoading ? (
          <div className="flex justify-center py-8">
            <LoadingSpinner />
          </div>
        ) : invitesError ? (
          <p className="text-red-400 py-4">
            Failed to load invites. Please refresh.
          </p>
        ) : invites.length === 0 ? (
          <p className="text-silver-400 py-4">No invites yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-silver-500 border-b border-charcoal-600">
                  <th className="pb-2 pr-4 font-medium">Invited</th>
                  <th className="pb-2 pr-4 font-medium">Status</th>
                  <th className="pb-2 pr-4 font-medium">Expires</th>
                  <th className="pb-2 pr-4 font-medium">By</th>
                  <th className="pb-2 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {invites.map((invite) => (
                  <tr
                    key={invite.id}
                    className="border-b border-charcoal-700 last:border-0"
                  >
                    <td className="py-3 pr-4">
                      <span className="text-warmwhite">
                        {invite.invited_name}
                      </span>
                      <div className="text-xs text-silver-500">
                        {invite.invited_email}
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge status={invite.status} />
                    </td>
                    <td className="py-3 pr-4 text-silver-400">
                      {formatDate(invite.expires_at)}
                    </td>
                    <td className="py-3 pr-4 text-silver-400">
                      {invite.invited_by_name || "—"}
                    </td>
                    <td className="py-3 text-right">
                      {invite.status === "pending" ? (
                        <button
                          type="button"
                          onClick={() => handleRevoke(invite)}
                          disabled={revokeMutation.isPending}
                          className="px-3 py-1.5 rounded-md text-xs font-medium text-red-400 hover:bg-charcoal-600 transition-colors"
                        >
                          Revoke
                        </button>
                      ) : (
                        <span className="text-xs text-silver-600">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ---------- Invite form ---------- */}
      <div className="card">
        <h3 className="text-lg font-semibold text-warmwhite mb-1">
          Invite a New Admin
        </h3>
        <p className="text-sm text-silver-400 mb-5">
          Creates a single-use link, valid for 48 hours. Nothing is emailed
          automatically — you share the link yourself.
        </p>
        <InviteForm onInviteCreated={handleInviteCreated} />
      </div>

      {/* ---------- Generated link ---------- */}
      {newInvite && (
        <div className="card border border-cobalt/40">
          <h3 className="text-lg font-semibold text-warmwhite mb-1">
            Invite link for {newInvite.invited_name}
          </h3>
          <p className="text-sm text-silver-400 mb-4">
            Send this to {newInvite.invited_email} yourself. It expires on{" "}
            <span className="text-warmwhite">
              {formatDate(newInvite.expires_at)}
            </span>
            .
          </p>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              readOnly
              value={newInvite.invite_link}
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
            Anyone holding this link can create an admin account until it is
            used, revoked, or expires. Share it privately.
          </p>
        </div>
      )}
    </div>
  );
}
