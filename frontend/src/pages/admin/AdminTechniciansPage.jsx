import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { technicianApi } from "../../services/api.js";
import { useAuth } from "../../contexts/AuthContext.jsx";
import LoadingSpinner from "../../components/LoadingSpinner.jsx";
import toast from "react-hot-toast";

/**
 * Technician management.
 *
 * Before this page, adding or changing a fitter required direct SQL — not
 * something the business can be handed. Audit log #50.
 *
 * "Remove" DEACTIVATES rather than deletes: bookings and orders reference the
 * technician, so deleting someone would erase who attended past jobs. Permanent
 * deletion is offered only when they have never been assigned, which covers a
 * record added by mistake.
 */

const EMPTY_FORM = {
  name: "",
  phone: "",
  email: "",
  color_code: "#0055CC",
};

// Distinct, readable swatches for the admin calendar.
const COLOUR_CHOICES = [
  "#0055CC",
  "#22C55E",
  "#F59E0B",
  "#EF4444",
  "#A855F7",
  "#06B6D4",
  "#EC4899",
  "#84CC16",
];

export default function AdminTechniciansPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const { data, isLoading } = useQuery({
    queryKey: ["technicians", "all"],
    // include_inactive so retired staff remain visible and can be reactivated.
    queryFn: () => technicianApi.listAll(),
    enabled: !!user && user.role === "admin",
  });

  const technicians = data?.data?.data || [];

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["technicians"] });
  };

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setShowForm(false);
  };

  const errorMessage = (err, fallback) =>
    err.response?.data?.error?.message || err.response?.data?.message || fallback;

  const createMutation = useMutation({
    mutationFn: (payload) => technicianApi.create(payload),
    onSuccess: () => {
      toast.success("Technician added");
      invalidate();
      resetForm();
    },
    onError: (err) => toast.error(errorMessage(err, "Failed to add technician")),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) => technicianApi.update(id, payload),
    onSuccess: () => {
      toast.success("Technician updated");
      invalidate();
      resetForm();
    },
    onError: (err) => toast.error(errorMessage(err, "Failed to update technician")),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => technicianApi.remove(id),
    onSuccess: () => {
      toast.success("Technician deleted");
      invalidate();
    },
    onError: (err) => toast.error(errorMessage(err, "Failed to delete technician")),
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    const payload = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      color_code: form.color_code,
      ...(form.email.trim() ? { email: form.email.trim() } : {}),
    };

    if (editingId) {
      updateMutation.mutate({ id: editingId, payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const handleEdit = (tech) => {
    setEditingId(tech.id);
    setForm({
      name: tech.name || "",
      phone: tech.phone || "",
      email: tech.email || "",
      color_code: tech.color_code || "#0055CC",
    });
    setShowForm(true);
  };

  const handleToggleStatus = (tech) => {
    const next = tech.status === "active" ? "inactive" : "active";
    const jobs =
      (tech.assignment_counts?.bookings || 0) + (tech.assignment_counts?.orders || 0);

    if (next === "inactive") {
      const warning =
        jobs > 0
          ? `${tech.name} is assigned to ${jobs} job(s). Those stay as they are — ` +
            `deactivating only removes them from NEW assignments.\n\nContinue?`
          : `Deactivate ${tech.name}? They will no longer appear when assigning work.`;
      if (!confirm(warning)) return;
    }

    updateMutation.mutate({ id: tech.id, payload: { status: next } });
  };

  const handleDelete = (tech) => {
    if (
      !confirm(
        `Permanently delete ${tech.name}?\n\n` +
          `This is only possible because they have never been assigned to a ` +
          `booking or order. It cannot be undone.`,
      )
    ) {
      return;
    }
    deleteMutation.mutate(tech.id);
  };

  if (!user || user.role !== "admin") {
    return (
      <div className="card text-center py-12">
        <p className="text-silver-400">Admin access required</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  const saving = createMutation.isPending || updateMutation.isPending;

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h2 className="text-3xl font-heading font-bold text-warmwhite mb-2">
            Technicians
          </h2>
          <p className="text-silver-400">
            The people who attend site visits and carry out installations
          </p>
        </div>
        <button
          onClick={() => {
            resetForm();
            setShowForm(true);
          }}
          className="btn-primary"
        >
          + Add Technician
        </button>
      </div>

      {showForm && (
        <div className="card mb-8">
          <h3 className="text-lg font-semibold text-warmwhite mb-4">
            {editingId ? "Edit Technician" : "Add Technician"}
          </h3>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="input-label">Full Name *</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Kevin Mwangi"
                  className="input-field"
                  required
                />
              </div>
              <div>
                <label className="input-label">Phone *</label>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+254712345678"
                  className="input-field"
                  required
                />
                <p className="mt-1 text-xs text-silver-500">
                  Must be +254 followed by 9 digits. Customers see this number.
                </p>
              </div>
              <div>
                <label className="input-label">Email (optional)</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="kevin@example.com"
                  className="input-field"
                />
              </div>
              <div>
                <label className="input-label">Calendar Colour</label>
                <div className="flex flex-wrap gap-2 mt-1">
                  {COLOUR_CHOICES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setForm({ ...form, color_code: c })}
                      aria-label={`Choose colour ${c}`}
                      className={`w-8 h-8 rounded-full border-2 transition-transform ${
                        form.color_code === c
                          ? "border-warmwhite scale-110"
                          : "border-transparent"
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <p className="mt-2 text-xs text-silver-500">
                  Used to tell technicians apart on the calendar.
                </p>
              </div>
            </div>

            <div className="flex gap-3">
              <button type="submit" disabled={saving} className="btn-primary">
                {saving ? "Saving..." : editingId ? "Update" : "Add Technician"}
              </button>
              <button type="button" onClick={resetForm} className="btn-secondary">
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {technicians.length === 0 ? (
        <div className="card text-center py-12">
          <p className="text-silver-400 mb-4">
            No technicians yet. Add your team so they can be assigned to site
            visits and installations.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {technicians.map((tech) => {
            const jobs =
              (tech.assignment_counts?.bookings || 0) +
              (tech.assignment_counts?.orders || 0);

            return (
              <div
                key={tech.id}
                className={`card flex flex-col sm:flex-row sm:items-center gap-4 ${
                  tech.status === "inactive" ? "opacity-60" : ""
                }`}
              >
                <span
                  className="w-4 h-4 rounded-full flex-shrink-0"
                  style={{ backgroundColor: tech.color_code }}
                  title={`Calendar colour ${tech.color_code}`}
                />

                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-warmwhite font-medium">{tech.name}</span>
                    {tech.status === "inactive" && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-charcoal-700 text-silver-400">
                        Inactive
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-silver-500 mt-1">
                    <span>{tech.phone}</span>
                    {tech.email && <span>{tech.email}</span>}
                    <span>
                      {jobs === 0
                        ? "No jobs assigned"
                        : `${tech.assignment_counts.bookings} visit(s), ${tech.assignment_counts.orders} installation(s)`}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => handleEdit(tech)}
                    className="btn-secondary text-xs py-1 px-3"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleToggleStatus(tech)}
                    disabled={updateMutation.isPending}
                    className="btn-secondary text-xs py-1 px-3"
                  >
                    {tech.status === "active" ? "Deactivate" : "Reactivate"}
                  </button>
                  {/* Only offered when they have never been assigned — otherwise
                      deleting would erase who attended past jobs. */}
                  {tech.can_delete && (
                    <button
                      onClick={() => handleDelete(tech)}
                      disabled={deleteMutation.isPending}
                      className="btn-ghost text-xs py-1 px-3 text-red-400 hover:text-red-300"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
