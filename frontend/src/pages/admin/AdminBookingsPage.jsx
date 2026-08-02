import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { bookingApi, technicianApi } from "../../services/api.js";
import { useAuth } from "../../contexts/AuthContext.jsx";
import LoadingSpinner from "../../components/LoadingSpinner.jsx";
import toast from "react-hot-toast";
import usePageSize from "../../hooks/usePageSize.js";

// timeZone: "UTC" is deliberate — booking slots are stored as plain wall-clock
// business hours, not timezone-aware instants. Converting to the viewer's local
// zone shifted every time by +3 in Kenya.
function formatDate(dateStr) {
  return new Date(dateStr).toLocaleDateString("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatTime(dateStr) {
  return new Date(dateStr).toLocaleTimeString("en-KE", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
}

const statusLabels = {
  scheduled: "Scheduled",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No Show",
};

export default function AdminBookingsPage() {
  const { user } = useAuth();
  const [activeStatus, setActiveStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [showConfirmDialog, setShowConfirmDialog] = useState(null);
  const [cancelReason, setCancelReason] = useState("");
  // 10 per page on phones, 20 from sm up — see usePageSize.
  const limit = usePageSize(10, 20);
  const queryClient = useQueryClient();

  // Page size changes on rotation; avoid being stranded past the last page.
  useEffect(() => {
    setPage(1);
  }, [limit]);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-bookings", activeStatus, page],
    queryFn: () =>
      bookingApi.adminList({
        status: activeStatus !== "all" ? activeStatus : undefined,
        limit,
        offset: (page - 1) * limit,
      }),
    enabled: !!user && user.role === "admin",
  });

  // Active technicians, for the assignment dropdown.
  const { data: techData } = useQuery({
    queryKey: ["technicians"],
    queryFn: () => technicianApi.list(),
    enabled: !!user && user.role === "admin",
    staleTime: 5 * 60 * 1000, // staff list changes rarely
  });
  const technicians = techData?.data?.data || [];

  const assignMutation = useMutation({
    mutationFn: ({ bookingId, technicianId }) =>
      bookingApi.adminAssignTechnician(bookingId, technicianId || null),
    onSuccess: (_res, vars) => {
      toast.success(
        vars.technicianId
          ? "Technician assigned — the customer has been notified"
          : "Technician unassigned",
      );
      queryClient.invalidateQueries({ queryKey: ["admin-bookings"] });
    },
    onError: (err) => {
      toast.error(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          "Failed to assign technician",
      );
    },
  });

  const handleAssignTechnician = (booking, technicianId) => {
    assignMutation.mutate({ bookingId: booking.id, technicianId });
  };

  // Close a past visit out. Until now nothing could set these, so every past
  // booking stayed "Scheduled" forever and the Completed / No Show tabs were
  // permanently empty. Audit #56.
  const closeOutMutation = useMutation({
    mutationFn: ({ id, status }) => bookingApi.update(id, { status }),
    onSuccess: (_res, vars) => {
      toast.success(
        vars.status === "completed"
          ? "Marked as completed"
          : "Marked as no-show",
      );
      queryClient.invalidateQueries({ queryKey: ["admin-bookings"] });
    },
    onError: (err) => {
      toast.error(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          "Failed to update the booking",
      );
    },
  });

  const cancelMutation = useMutation({
    // `reason` is passed straight into the cancellation SMS by the backend.
    mutationFn: ({ id, reason }) =>
      bookingApi.update(id, {
        status: "cancelled",
        ...(reason ? { reason } : {}),
      }),
    onSuccess: () => {
      toast.success("Booking cancelled successfully");
      queryClient.invalidateQueries({ queryKey: ["admin-bookings"] });
      setShowConfirmDialog(null);
      setCancelReason("");
    },
    onError: () => {
      toast.error("Failed to cancel booking. Please try again.");
    },
  });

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

  const bookings = data?.data?.data || [];
  // The API returns the count at `pagination.total`, NOT `total`. Reading the
  // wrong level made this 0, which made totalPages 0, which meant the pagination
  // controls never rendered — so every booking past the first page was
  // unreachable, and the header claimed "0 bookings" while listing several.
  const total = data?.data?.pagination?.total || 0;
  const totalPages = Math.ceil(total / limit);

  const handleCancel = (booking) => {
    setShowConfirmDialog(booking.id);
  };

  const confirmCancel = (bookingId) => {
    cancelMutation.mutate({
      id: bookingId,
      reason: cancelReason.trim() || undefined,
    });
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h2 className="text-3xl font-heading font-bold text-warmwhite mb-2">
            All Bookings
          </h2>
          <p className="text-silver-400">
            Manage all client bookings and site visits
          </p>
        </div>
        <div className="text-sm text-silver-500">
          {total} booking{total !== 1 ? "s" : ""}
        </div>
      </div>

      {/* Status filter */}
      <div className="filter-tabs">
        <button
          onClick={() => {
            setActiveStatus("all");
            setPage(1);
          }}
          className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
            activeStatus === "all"
              ? "bg-cobalt text-white"
              : "bg-charcoal-700 text-silver-400 hover:text-warmwhite hover:bg-charcoal-600"
          }`}
        >
          All
        </button>
        {Object.entries(statusLabels).map(([key, label]) => (
          <button
            key={key}
            onClick={() => {
              setActiveStatus(key);
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
              activeStatus === key
                ? "bg-cobalt text-white"
                : "bg-charcoal-700 text-silver-400 hover:text-warmwhite hover:bg-charcoal-600"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Bookings list */}
      {bookings.length === 0 ? (
        <div className="card text-center py-12">
          <p className="text-silver-400">No bookings found</p>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const canCancel = booking.status === "scheduled";
            // Slots are wall-clock values stored as UTC, so compare like for
            // like rather than against the browser's local time.
            const isPast = new Date(booking.scheduled_at) < new Date();

            return (
              <div key={booking.id} className="card">
                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-2">
                      <span className="text-warmwhite font-medium">
                        {booking.reference_number}
                      </span>
                      <span className={`badge badge-${booking.status}`}>
                        {statusLabels[booking.status] || booking.status}
                      </span>
                    </div>
                    {/* Service, location, date and time on as few lines as
                        possible — four separate rows per booking made a page of
                        ten an enormous scroll on a phone. The separators are
                        hidden when the text wraps to its own line anyway. */}
                    <p className="text-sm text-silver-300 capitalize">
                      {booking.service_type?.replace(/_/g, " ")}
                      <span className="text-silver-600"> · </span>
                      <span className="text-silver-500">{booking.location}</span>
                    </p>
                    <p className="text-sm text-silver-500 mt-0.5">
                      {formatDate(booking.scheduled_at)}
                      <span className="text-silver-600"> · </span>
                      {formatTime(booking.scheduled_at)}
                    </p>

                    {/* Technician assignment. The technicians table and its
                        colour codes have existed since migration 2, but nothing
                        ever set assigned_technician_id — so no customer could
                        be told who was attending. */}
                    {booking.status !== "cancelled" && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <label className="text-xs text-silver-500 sm:w-auto">
                          Technician
                        </label>
                        <select
                          value={booking.assigned_technician?.id || ""}
                          onChange={(e) =>
                            handleAssignTechnician(booking, e.target.value)
                          }
                          disabled={assignMutation.isPending}
                          // .input-field is w-full; full width suits a phone,
                          // but pin it to a sensible size from sm up.
                          className="input-field py-1 px-2 text-sm w-full sm:w-auto sm:min-w-[11rem]"
                        >
                          <option value="">Unassigned</option>
                          {technicians.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                        {/* All four endpoints now return `assigned_technician`.
                            This page previously read `technician_name`, which
                            existed nowhere — so no technician ever displayed,
                            assigned or not. Audit log #50. */}
                        {booking.assigned_technician?.phone && (
                          <span className="text-xs text-silver-500">
                            {booking.assigned_technician.phone}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-start gap-2 sm:flex-shrink-0">
                    {/* Once the visit time has passed, closing it out is the
                        useful action — not cancelling it. */}
                    {booking.status === "scheduled" && isPast && (
                      <>
                        <button
                          onClick={() =>
                            closeOutMutation.mutate({
                              id: booking.id,
                              status: "completed",
                            })
                          }
                          disabled={closeOutMutation.isPending}
                          className="btn-secondary text-xs py-1 px-3"
                        >
                          Mark Completed
                        </button>
                        <button
                          onClick={() =>
                            closeOutMutation.mutate({
                              id: booking.id,
                              status: "no_show",
                            })
                          }
                          disabled={closeOutMutation.isPending}
                          className="btn-ghost text-xs py-1 px-3 text-amber-400 hover:text-amber-300"
                        >
                          No Show
                        </button>
                      </>
                    )}
                    {canCancel && (
                      <button
                        onClick={() => handleCancel(booking)}
                        disabled={cancelMutation.isPending}
                        className="btn-ghost text-red-400 hover:text-red-300"
                      >
                        Cancel Booking
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Confirmation Dialog */}
      {showConfirmDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="fixed inset-0 bg-black/60" onClick={() => setShowConfirmDialog(null)} />
          {/* `relative` is REQUIRED — without it the fixed backdrop paints over
              this static box and blocks all clicks. */}
          <div className="relative bg-charcoal-700 border border-charcoal-600 rounded-lg p-6 w-full max-w-md mx-auto">
            <h3 className="text-lg font-heading font-bold text-warmwhite mb-4">
              Cancel Booking
            </h3>
            <p className="text-silver-400 mb-4">
              Are you sure you want to cancel this booking? This action will restore the time slot and send a confirmation SMS to the client.
            </p>

            <div className="mb-6">
              <label htmlFor="admin_cancel_reason" className="input-label">
                Reason (optional — included in the client&apos;s SMS)
              </label>
              <input
                id="admin_cancel_reason"
                type="text"
                maxLength={500}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. Technician unavailable, rescheduling"
                className="input-field"
              />
            </div>

            <div className="flex gap-3 justify-end">
              <button
                onClick={() => {
                  setShowConfirmDialog(null);
                  setCancelReason("");
                }}
                className="btn-secondary"
              >
                Keep Booking
              </button>
              <button
                onClick={() => confirmCancel(showConfirmDialog)}
                disabled={cancelMutation.isPending}
                className="btn-ghost bg-red-500 hover:bg-red-600 text-white"
              >
                {cancelMutation.isPending ? "Cancelling..." : "Yes, Cancel"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex justify-center gap-2 mt-8">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="btn-secondary disabled:opacity-50"
          >
            Previous
          </button>
          <span className="px-4 py-2 text-sm text-silver-400">
            Page {page} of {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="btn-secondary disabled:opacity-50"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}