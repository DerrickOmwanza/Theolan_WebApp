import { useState, useEffect } from "react";
import {
  useQuery,
  useMutation,
  useQueryClient,
  keepPreviousData,
} from "@tanstack/react-query";
import { bookingApi } from "../services/api.js";
import { useAuth } from "../contexts/AuthContext.jsx";
import LoadingSpinner from "../components/LoadingSpinner.jsx";
import Pagination from "../components/Pagination.jsx";
import DateTimePicker from "../components/DateTimePicker.jsx";
import toast from "react-hot-toast";
import usePageSize from "../hooks/usePageSize.js";

// Previously unpaginated — a customer with more than 20 bookings could not see
// the older ones, since the backend caps at 20 by default.

// Filter tabs, matching the Orders page. Without these, cancelled bookings
// stacked up in the list and buried the customer's actual upcoming visits.
// Only statuses a client can meaningfully filter by are offered.
const BOOKING_FILTERS = [
  { value: "all", label: "All" },
  { value: "scheduled", label: "Scheduled" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

// Raw database values were rendered directly, so customers saw "scheduled" and
// "no_show" rather than proper labels. The admin pages already had this map.
const statusLabels = {
  scheduled: "Scheduled",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No Show",
};

const statusColors = {
  scheduled: "badge-scheduled",
  completed: "badge-completed",
  cancelled: "badge-cancelled",
  no_show: "badge-cancelled",
};

export default function BookingsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [showConfirmDialog, setShowConfirmDialog] = useState(null);
  const [cancelReason, setCancelReason] = useState("");
  // Reschedule dialog state
  const [rescheduleBooking, setRescheduleBooking] = useState(null);
  const [newDate, setNewDate] = useState(null);
  const [newTime, setNewTime] = useState(null);
  const [cancelError, setCancelError] = useState(null);

  const [page, setPage] = useState(1);
  // 10 per page on phones, 20 from sm up — each record is a full-width
  // card on mobile, so 20 was a very long scroll.
  const ITEMS_PER_PAGE = usePageSize(10, 20);
  const [activeFilter, setActiveFilter] = useState("all");

  const { data, isLoading, error } = useQuery({
    queryKey: ["bookings", user?.id, activeFilter, page],
    queryFn: () =>
      bookingApi.list({
        limit: ITEMS_PER_PAGE,
        offset: (page - 1) * ITEMS_PER_PAGE,
        ...(activeFilter !== "all" ? { status: activeFilter } : {}),
      }),
    enabled: !!user,
    placeholderData: keepPreviousData,
  });

  // Filtering while on a later page would otherwise land on an empty view.
  useEffect(() => {
    setPage(1);
  }, [activeFilter]);

  // Page size changes on rotation; without this you can be left
  // past the new final page.
  useEffect(() => {
    setPage(1);
  }, [ITEMS_PER_PAGE]);

  // Available slots — only fetched once the reschedule dialog is opened.
  const { data: slotsData, isLoading: slotsLoading } = useQuery({
    queryKey: ["available-slots", "reschedule"],
    queryFn: () => {
      const from = new Date();
      const to = new Date(Date.now() + 84 * 24 * 60 * 60 * 1000);
      return bookingApi.getAvailableSlots({
        start_date: from.toISOString().split("T")[0],
        end_date: to.toISOString().split("T")[0],
      });
    },
    enabled: rescheduleBooking !== null,
  });

  // API shape: response.data = { success, data: [{ date, slots: [...] }, ...] }
  const slotsByDate = {};
  const slotGroups = slotsData?.data?.data;
  if (Array.isArray(slotGroups)) {
    slotGroups.forEach((group) => {
      if (group?.date && Array.isArray(group.slots)) {
        slotsByDate[group.date] = group.slots;
      }
    });
  }
  const availableDates = Object.keys(slotsByDate).sort();

  const closeReschedule = () => {
    setRescheduleBooking(null);
    setNewDate(null);
    setNewTime(null);
  };

  const rescheduleMutation = useMutation({
    // `status` is REQUIRED by the backend's update schema even when only the
    // time is changing, so the existing status is sent alongside scheduled_at.
    mutationFn: ({ id, scheduled_at }) =>
      bookingApi.update(id, { status: "scheduled", scheduled_at }),
    onSuccess: () => {
      toast.success("Booking rescheduled — a confirmation SMS is on its way");
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      queryClient.invalidateQueries({ queryKey: ["available-slots"] });
      closeReschedule();
    },
    onError: (error) => {
      toast.error(
        error.response?.data?.message ||
          "Could not reschedule. That slot may have just been taken.",
      );
    },
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }) =>
      bookingApi.update(id, {
        status: "cancelled",
        ...(reason ? { reason } : {}),
      }),
    onSuccess: () => {
      toast.success("Booking cancelled successfully");
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      setShowConfirmDialog(null);
      setCancelReason("");
      setCancelError(null);
    },
    onError: (error) => {
      const message = error.response?.data?.error === "VALIDATION_ERROR"
        ? error.response?.data?.message || "Unable to cancel booking"
        : "Failed to cancel booking. Please try again.";
      toast.error(message);
      setCancelError(message);
    },
  });

  const handleCancel = (booking) => {
    setShowConfirmDialog(booking.id);
  };

  const confirmCancel = (booking) => {
    cancelMutation.mutate({ id: booking.id, reason: cancelReason.trim() || undefined });
  };

  const cancelScheduledBooking = (booking) => {
    if (booking.status !== 'scheduled') return;
    handleCancel(booking);
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (error) {
    console.error("Failed to load bookings:", error);
    return (
      <div className="card text-center py-12">
        <p className="text-red-400">
          Failed to load bookings. Please try again.
        </p>
        {error.response?.status === 401 && (
          <p className="text-sm text-silver-500 mt-2">
            Authentication required. Please log in again.
          </p>
        )}
      </div>
    );
  }

  const bookings = data?.data?.data || [];
  const totalBookings = data?.data?.pagination?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalBookings / ITEMS_PER_PAGE));

  return (
    <div>
      <h2 className="text-3xl font-heading font-bold text-warmwhite mb-2">
        My Bookings
      </h2>
      <p className="text-silver-400 mb-6">Your site visit appointments</p>

      {/* Status filter tabs */}
      <div className="filter-tabs">
        {BOOKING_FILTERS.map((filter) => (
          <button
            key={filter.value}
            onClick={() => setActiveFilter(filter.value)}
            className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
              activeFilter === filter.value
                ? "bg-cobalt text-white"
                : "bg-charcoal-700 text-silver-400 hover:text-warmwhite hover:bg-charcoal-600"
            }`}
          >
            {filter.label}
          </button>
        ))}
      </div>

      {bookings.length === 0 ? (
        <div className="card text-center py-12">
          <p className="text-silver-400 mb-4">
            {activeFilter !== "all"
              ? `No ${activeFilter} bookings.`
              : "You haven't booked any site visits yet."}
          </p>
          {activeFilter === "all" ? (
            <a href="/booking" className="btn-primary inline-block">
              Book a Visit
            </a>
          ) : (
            <button
              onClick={() => setActiveFilter("all")}
              className="btn-secondary"
            >
              Show all bookings
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const hoursRemaining = booking.scheduled_at
              ? (new Date(booking.scheduled_at) - Date.now()) / (1000 * 60 * 60)
              : 0;
            const canCancel = booking.status === "scheduled" && hoursRemaining >= 48 && !cancelError;

            return (
              <div
                key={booking.id}
                className="card flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 mb-1">
                    <span className="text-warmwhite font-medium">
                      {booking.reference_number}
                    </span>
                    <span
                      className={`badge ${statusColors[booking.status] || ""}`}
                    >
                      {statusLabels[booking.status] || booking.status}
                    </span>
                    {/* A visit whose time has passed but which nobody has closed
                        out still reads "Scheduled". Saying so plainly is better
                        than implying it is still upcoming. */}
                    {booking.status === "scheduled" &&
                      new Date(booking.scheduled_at) < new Date() && (
                        <span className="text-xs text-silver-500">
                          Visit date passed
                        </span>
                      )}
                  </div>
                  {/* /_/g — the raw value was shown as-is, so customers read
                      "Gypsum_ceilings" and "Aluminium_fabrications". */}
                  <p className="text-sm text-silver-400 capitalize">
                    {booking.service_type?.replace(/_/g, " ")}
                  </p>
                  <p className="text-sm text-silver-500">
                    {/* timeZone: "UTC" is deliberate. Slots are stored as plain
                        wall-clock business hours (09:00–16:30), so converting to
                        the viewer's local zone shifted every booking by +3 and
                        made the chosen time look like it had changed itself. */}
                    {new Date(booking.scheduled_at).toLocaleDateString("en-KE", {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: "UTC",
                    })}
                  </p>
                </div>

                {/* flex-wrap on mobile: the technician details, Reschedule and
                    Cancel Booking sat in one non-wrapping row that ran past the
                    card edge — "Cancel Booking" was clipped in half. */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:flex-nowrap sm:flex-shrink-0">
                  {/* Who is attending, and how to reach them on the day. The
                      client endpoint returns `assigned_technician` (the admin
                      one returns `technician` — different keys, same data).
                      No longer hidden on mobile: this is exactly the detail a
                      customer wants on their phone when someone is due. */}
                  {booking.assigned_technician && (
                    <div className="text-sm text-silver-400">
                      Technician:{" "}
                      <span className="text-warmwhite">
                        {booking.assigned_technician.name}
                      </span>
                      {booking.assigned_technician.phone && (
                        <>
                          {" · "}
                          <a
                            href={`tel:${booking.assigned_technician.phone}`}
                            className="text-cobalt-300 hover:text-cobalt"
                          >
                            {booking.assigned_technician.phone}
                          </a>
                        </>
                      )}
                    </div>
                  )}
                  
                  {booking.status === "scheduled" && canCancel && (
                    <button
                      onClick={() => setRescheduleBooking(booking)}
                      className="btn-ghost text-cobalt-300 hover:text-cobalt"
                    >
                      Reschedule
                    </button>
                  )}

                  {booking.status === "scheduled" && canCancel && (
                    <button
                      onClick={() => handleCancel(booking)}
                      disabled={cancelMutation.isPending}
                      className="btn-ghost text-red-400 hover:text-red-300"
                    >
                      Cancel Booking
                    </button>
                  )}

                  {booking.status === "scheduled" && !canCancel && hoursRemaining < 48 && (
                    <span className="text-xs text-silver-500" title="Bookings can only be cancelled 48 hours in advance">
                      Cannot cancel
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Reschedule Dialog */}
      {rescheduleBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="fixed inset-0 bg-black/60" onClick={closeReschedule} />
          <div className="relative bg-charcoal-700 border border-charcoal-600 rounded-lg p-6 w-full max-w-lg mx-auto my-8">
            <h3 className="text-lg font-heading font-bold text-warmwhite mb-2">
              Reschedule Booking
            </h3>
            <p className="text-sm text-silver-400 mb-4">
              Currently{" "}
              <span className="text-warmwhite">
                {rescheduleBooking.scheduled_at
                  ? new Date(rescheduleBooking.scheduled_at).toLocaleString("en-KE", {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone: "UTC",
                    })
                  : "—"}
              </span>
              . Pick a new date and time — your original slot is released
              automatically and we&apos;ll text you a confirmation.
            </p>

            <DateTimePicker
              availableDates={availableDates}
              slotsByDate={slotsByDate}
              selectedDate={newDate}
              selectedTime={newTime}
              onSelectDate={(date) => {
                setNewDate(date);
                setNewTime(null);
              }}
              onSelectTime={(time) => setNewTime(time)}
              loading={slotsLoading}
            />

            <div className="flex gap-3 justify-end mt-6">
              <button onClick={closeReschedule} className="btn-secondary">
                Keep Current Time
              </button>
              <button
                onClick={() =>
                  rescheduleMutation.mutate({
                    id: rescheduleBooking.id,
                    scheduled_at: newTime,
                  })
                }
                disabled={!newTime || rescheduleMutation.isPending}
                className="btn-primary disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {rescheduleMutation.isPending ? "Rescheduling..." : "Confirm New Time"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      {showConfirmDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="fixed inset-0 bg-black/60" onClick={() => setShowConfirmDialog(null)} />
          {/* `relative` is REQUIRED: the backdrop above is positioned (fixed)
              while this box was static, so the backdrop painted on top of it and
              swallowed every click — the dialog looked frozen. */}
          <div className="relative bg-charcoal-700 border border-charcoal-600 rounded-lg p-6 w-full max-w-md mx-auto">
            <h3 className="text-lg font-heading font-bold text-warmwhite mb-4">
              Cancel Booking
            </h3>
            <p className="text-silver-400 mb-4">
              Are you sure you want to cancel this booking? This action will restore the time slot and send a confirmation SMS to your phone.
            </p>

            {/* The backend already passes this reason into the cancellation SMS
                — it was simply never collected. */}
            <div className="mb-6">
              <label htmlFor="cancel_reason" className="input-label">
                Reason (optional)
              </label>
              <input
                id="cancel_reason"
                type="text"
                maxLength={500}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. No longer needed, rescheduling later"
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
                onClick={() => confirmCancel({ id: showConfirmDialog })}
                disabled={cancelMutation.isPending}
                className="btn-ghost bg-red-500 hover:bg-red-600 text-white"
              >
                {cancelMutation.isPending ? "Cancelling..." : "Yes, Cancel"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Error message for cancelled bookings */}
      {cancelError && (
        <div className="card text-center py-12">
          <p className="text-red-400 mb-4">{cancelError}</p>
          <p className="text-sm text-silver-400">
            If you need to cancel a booking within 48 hours, please contact us directly.
          </p>
        </div>
      )}

      <Pagination page={page} totalPages={totalPages} onChange={setPage} />
    </div>
  );
}