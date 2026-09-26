import { useState, useCallback, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { orderApi, paymentApi } from "../services/api.js";
import { useAuth } from "../contexts/AuthContext.jsx";
import LoadingSpinner from "../components/LoadingSpinner.jsx";
import PaybillInstructions from "../components/PaybillInstructions.jsx";
import paybill from "../config/payment.js";

// ============================================================
// Constants
// ============================================================

const STATUS_STEPS = [
  "quoted",
  "confirmed",
  "fabrication",
  "ready",
  "installed",
];

const statusLabels = {
  quoted: "Quoted",
  confirmed: "Confirmed",
  fabrication: "Fabrication",
  ready: "Ready for Install",
  installed: "Installed",
  cancelled: "Cancelled",
};

const paymentLabels = {
  unpaid: "Unpaid",
  partially_paid: "Part Paid",
  deposit_received: "Deposit Paid",
  paid_in_full: "Paid in Full",
};

const documentTypeLabels = {
  quotation: "Quotation",
  invoice: "Invoice",
  receipt: "Receipt",
};

// The in-app M-Pesa STK push needs a production Daraja app + Paybill the
// client hasn't gone live with yet (BL-21) — until then, showing the button
// would let a customer trigger a request that can never actually succeed.
// Absent/anything-but-"true" = dormant, matching config/payment.js's
// "unconfigured = hidden" pattern. Flip VITE_MPESA_PAYMENTS_ENABLED=true in
// Vercel once the client's Paybill is live — no code change needed.
const MPESA_PAYMENTS_ENABLED = import.meta.env.VITE_MPESA_PAYMENTS_ENABLED === "true";

function formatKes(amount) {
  return `KES ${parseFloat(amount).toLocaleString()}`;
}

function formatDate(dateStr) {
  if (!dateStr) return "";
  return new Date(dateStr).toLocaleDateString("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(dateStr) {
  if (!dateStr) return "";
  return new Date(dateStr).toLocaleDateString("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// ============================================================
// Status Stepper Component
// Visualizes the order state machine pipeline
// ============================================================

function StatusStepper({ currentStatus, isCancelled }) {
  const currentIndex = STATUS_STEPS.indexOf(currentStatus);

  if (isCancelled) {
    return (
      <div className="flex items-center gap-3 p-4 rounded-lg bg-red-500/10 border border-red-500/20">
        <div className="w-8 h-8 rounded-full bg-red-500/20 flex items-center justify-center flex-shrink-0">
          <svg
            className="w-4 h-4 text-red-400"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M6 18L18 6M6 6l12 12"
            />
          </svg>
        </div>
        <div>
          <p className="text-red-400 font-medium text-sm">Order Cancelled</p>
          <p className="text-silver-500 text-xs">
            This order has been cancelled
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between">
      {STATUS_STEPS.map((step, index) => {
        const isCompleted = index < currentIndex;
        const isCurrent = index === currentIndex;
        // eslint-disable-next-line no-unused-vars
        const _isPending = index > currentIndex;

        return (
          <div key={step} className="flex-1 flex items-center">
            {/* Step circle + label */}
            {/* max-w on mobile so a long label like "Ready for Install" wraps
                inside its own column instead of forcing the stepper wider than
                the screen — the last step was clipped to "In…". */}
            <div className="flex flex-col items-center flex-shrink-0 max-w-[3.75rem] sm:max-w-none">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium transition-colors ${
                  isCompleted
                    ? "bg-green-500 text-white"
                    : isCurrent
                      ? "bg-cobalt text-white ring-4 ring-cobalt/20"
                      : "bg-charcoal-600 text-silver-500"
                }`}
              >
                {isCompleted ? (
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                ) : (
                  index + 1
                )}
              </div>
              <span
                className={`mt-1.5 text-[10px] sm:text-xs leading-tight text-center whitespace-normal sm:whitespace-nowrap ${
                  isCompleted
                    ? "text-green-400"
                    : isCurrent
                      ? "text-cobalt-300 font-medium"
                      : "text-silver-500"
                }`}
              >
                {statusLabels[step]}
              </span>
            </div>

            {/* Connector line */}
            {index < STATUS_STEPS.length - 1 && (
              <div
                className={`flex-1 h-0.5 mx-2 ${
                  index < currentIndex ? "bg-green-500" : "bg-charcoal-600"
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ============================================================
// Timeline Component
// Shows order events chronologically
// ============================================================

function OrderTimeline({ events }) {
  if (!events || events.length === 0) return null;

  return (
    <div className="space-y-0">
      {events.map((event, index) => (
        <div key={event.id} className="flex gap-4">
          {/* Timeline line + dot */}
          <div className="flex flex-col items-center">
            <div
              className={`w-3 h-3 rounded-full flex-shrink-0 mt-1 ${
                event.is_current
                  ? "bg-cobalt ring-4 ring-cobalt/20"
                  : "bg-charcoal-500"
              }`}
            />
            {index < events.length - 1 && (
              <div className="w-0.5 flex-1 bg-charcoal-600 min-h-[24px]" />
            )}
          </div>

          {/* Event content */}
          <div className={`pb-6 ${index === events.length - 1 ? "pb-0" : ""}`}>
            <p
              className={`text-sm font-medium ${event.is_current ? "text-cobalt-300" : "text-silver-300"}`}
            >
              {event.title}
            </p>
            {event.description && (
              <p className="text-xs text-silver-500 mt-0.5">
                {event.description}
              </p>
            )}
            <p className="text-xs text-silver-600 mt-1">
              {formatDateTime(event.occurred_at)}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

// ============================================================
// Payment Modal Component
// M-Pesa STK Push trigger with polling
// ============================================================

function PaymentModal({ order, onClose, onSuccess }) {
  const { user } = useAuth();
  // eslint-disable-next-line no-unused-vars
  const queryClient = useQueryClient();
  const [step, setStep] = useState("form"); // form | processing | success | failed
  const [phone, setPhone] = useState(user?.phone || "");
  const [amount, setAmount] = useState("");
  // eslint-disable-next-line no-unused-vars
  const [checkoutRequestId, setCheckoutRequestId] = useState(null);
  const [error, setError] = useState("");
  const [pollCount, setPollCount] = useState(0);

  const remaining =
    parseFloat(order.total_price_kes) - parseFloat(order.paid_amount_kes);

  // What this payment is FOR. Until the 40% deposit has been met, the amount due
  // is the outstanding deposit — not the whole balance. The button says "Pay
  // Deposit", so offering the full price contradicted it and made the customer
  // work out the figure themselves.
  const paidSoFar = parseFloat(order.paid_amount_kes) || 0;
  const depositRequired = parseFloat(order.deposit_amount_kes) || 0;
  const depositOutstanding = Math.max(0, depositRequired - paidSoFar);
  const isDepositStage = depositOutstanding > 0;
  const suggestedAmount = isDepositStage
    ? Math.min(depositOutstanding, remaining)
    : remaining;

  // Prefill with the amount actually due, while leaving it editable — a customer
  // may choose to pay more than the deposit, up to the full balance.
  useEffect(() => {
    if (amount === "" && suggestedAmount > 0) {
      setAmount(String(Math.round(suggestedAmount)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggestedAmount]);

  // STK Push expires in ~2 min on phone. We poll for 90 seconds total (30 attempts x 3s).
  const MAX_POLL_ATTEMPTS = 30;
  const POLL_INTERVAL_MS = 3000;
  const totalTimeoutSec = MAX_POLL_ATTEMPTS * (POLL_INTERVAL_MS / 1000);
  const timeRemaining = Math.max(0, totalTimeoutSec - pollCount * (POLL_INTERVAL_MS / 1000));

  const handlePay = async (e) => {
    e.preventDefault();
    setError("");
    setPollCount(0);

    const payAmount = parseFloat(amount);
    if (!payAmount || payAmount <= 0) {
      setError("Enter a valid amount");
      return;
    }
    if (payAmount > remaining) {
      setError(`Amount cannot exceed ${formatKes(remaining)}`);
      return;
    }

    // Normalize phone: ensure it starts with +254
    let normalizedPhone = phone.replace(/\s/g, "");
    if (normalizedPhone.startsWith("0")) {
      normalizedPhone = "+254" + normalizedPhone.slice(1);
    } else if (
      normalizedPhone.startsWith("7") ||
      normalizedPhone.startsWith("1")
    ) {
      normalizedPhone = "+254" + normalizedPhone;
    } else if (!normalizedPhone.startsWith("+")) {
      normalizedPhone = "+254" + normalizedPhone;
    }

    setStep("processing");

    try {
      const response = await paymentApi.initiateSTK({
        order_id: order.id,
        amount_kes: payAmount,
        phone_number: normalizedPhone,
      });

      const requestId = response.data.data.checkout_request_id;
      setCheckoutRequestId(requestId);

      // Poll for payment status every 3 seconds
      let attempts = 0;
      const poll = async () => {
        try {
          const statusRes = await paymentApi.getPaymentStatus(requestId);
          const status = statusRes.data.data.status;

          if (status === "success") {
            setStep("success");
            onSuccess();
            return;
          }
          if (status === "failed") {
            setStep("failed");
            setError("Payment was not successful. Please try again.");
            return;
          }
          if (status === "cancelled") {
            setStep("failed");
            setError("Payment was cancelled or expired. Please try again.");
            return;
          }

          // Still pending — poll again
          attempts++;
          setPollCount(attempts);
          if (attempts < MAX_POLL_ATTEMPTS) {
            setTimeout(poll, POLL_INTERVAL_MS);
          } else {
            setStep("failed");
            setError(
              `Payment verification timed out after ${totalTimeoutSec / 60} minutes. Check your M-Pesa messages and refresh the page, or try again.`,
            );
          }
        } catch {
          attempts++;
          setPollCount(attempts);
          if (attempts < MAX_POLL_ATTEMPTS) {
            setTimeout(poll, POLL_INTERVAL_MS);
          } else {
            setStep("failed");
            setError("Could not verify payment. Check your M-Pesa messages or try again.");
          }
        }
      };

      setTimeout(poll, POLL_INTERVAL_MS);
    } catch (err) {
      setStep("failed");
      setError(
        err.response?.data?.message ||
          "Payment initiation failed. Please try again.",
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="fixed inset-0 bg-black/60" onClick={onClose} />
      <div className="relative bg-charcoal-700 border border-charcoal-600 rounded-lg p-6 w-full max-w-md shadow-xl my-8">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-silver-400 hover:text-warmwhite"
        >
          <svg
            className="w-5 h-5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M6 18L18 6M6 6l12 12"
            />
          </svg>
        </button>

        {step === "form" && (
          <>
            <h3 className="text-lg font-heading font-bold text-warmwhite mb-1">
              Pay for Order
            </h3>
            <p className="text-sm text-silver-400 mb-6">
              {order.reference_number} —{" "}
              {isDepositStage ? (
                <>
                  <span className="text-gold-400">
                    {formatKes(depositOutstanding)} deposit due
                  </span>{" "}
                  of {formatKes(remaining)} total
                </>
              ) : (
                <>{formatKes(remaining)} remaining</>
              )}
            </p>

            <form onSubmit={handlePay} className="space-y-4">
              <div>
                <label className="input-label">
                  Amount (KES)
                  {isDepositStage && (
                    <span className="ml-2 font-normal text-xs text-silver-500">
                      deposit prefilled — you may pay more
                    </span>
                  )}
                </label>
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={`Min 1 — Max ${formatKes(remaining)}`}
                  className="input-field"
                  min="1"
                  max={remaining}
                  required
                />
              </div>

              <div>
                <label className="input-label">M-Pesa Phone Number</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0712 345 678"
                  className="input-field"
                  required
                />
              </div>

              {error && <p className="input-error">{error}</p>}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-ghost flex-1"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary flex-1">
                  Pay with M-Pesa
                </button>
              </div>
            </form>
          </>
        )}

        {step === "processing" && (
          <div className="text-center py-8">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-green-500/10 flex items-center justify-center">
              <svg
                className="w-8 h-8 text-green-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z"
                />
              </svg>
            </div>
            <h3 className="text-lg font-heading font-bold text-warmwhite mb-2">
              Check Your Phone
            </h3>
            <p className="text-sm text-silver-400 mb-6">
              An M-Pesa prompt has been sent to your phone. Enter your PIN to
              complete payment.
            </p>
            <div className="flex justify-center">
              <LoadingSpinner size="md" />
            </div>
            {/* Countdown timer */}
            <div className="mt-4">
              <div className="inline-flex items-center gap-2 px-4 py-2 bg-charcoal-600 rounded-full">
                <svg className="w-4 h-4 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span className="text-sm text-amber-400 font-mono">
                  {Math.floor(timeRemaining / 60)}:{(timeRemaining % 60).toString().padStart(2, "0")} remaining
                </span>
              </div>
            </div>
            <p className="text-xs text-silver-500 mt-4">
              Waiting for payment confirmation...
            </p>
          </div>
        )}

        {step === "success" && (
          <div className="text-center py-8">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-green-500/20 flex items-center justify-center">
              <svg
                className="w-8 h-8 text-green-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5 13l4 4L19 7"
                />
              </svg>
            </div>
            <h3 className="text-lg font-heading font-bold text-warmwhite mb-2">
              Payment Successful!
            </h3>
            <p className="text-sm text-silver-400 mb-6">
              Your payment has been confirmed. You will receive an SMS shortly.
            </p>
            <button onClick={onClose} className="btn-primary">
              Done
            </button>
          </div>
        )}

        {step === "failed" && (
          <div className="text-center py-8">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-red-500/20 flex items-center justify-center">
              <svg
                className="w-8 h-8 text-red-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </div>
            <h3 className="text-lg font-heading font-bold text-warmwhite mb-2">
              Payment Failed
            </h3>
            <p className="text-sm text-silver-400 mb-4">{error}</p>
            <div className="flex gap-3 justify-center">
              <button onClick={onClose} className="btn-ghost">
                Close
              </button>
              <button
                onClick={() => {
                  setStep("form");
                  setError("");
                }}
                className="btn-primary"
              >
                Try Again
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================
// OrderDetailPage
// Main page component
// ============================================================

export default function OrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [showPayment, setShowPayment] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ["order", id],
    queryFn: () => orderApi.getById(id),
    enabled: !!id,
  });

  const order = data?.data?.data;

  // Documents (BL-27) — quotations/invoices the business has actually sent.
  // A draft or voided one never appears here; the backend filters that.
  const { data: documentsData } = useQuery({
    queryKey: ["order-documents", id],
    queryFn: () => orderApi.getMyDocuments(id),
    enabled: !!order,
  });
  const documents = documentsData?.data?.data || [];
  const [downloadingDocId, setDownloadingDocId] = useState(null);

  const handleDownloadDocument = async (doc) => {
    setDownloadingDocId(doc.id);
    try {
      const res = await orderApi.downloadMyDocumentPdf(id, doc.id);
      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      alert("Could not download this document right now. Please try again.");
    } finally {
      setDownloadingDocId(null);
    }
  };

  const isCancelled = order?.status === "cancelled";
  const remaining = order
    ? parseFloat(order.total_price_kes) - parseFloat(order.paid_amount_kes)
    : 0;

  // A `quoted` order has TWO sub-states that look identical in `status`:
  //   • not yet priced  → deposit_amount_kes is null. The figure on screen is
  //     the customer's own calculator ESTIMATE. There is nothing official to
  //     pay yet — an admin sets the real price after the site visit.
  //   • priced          → deposit_amount_kes is set. The 40% deposit is now due.
  // `updatePricing` leaves the order at `status: 'quoted'` and only fills in
  // deposit_amount, so that field — not the status — is what says "payable".
  // Without this guard the Pay button showed on an unpriced quote and asked for
  // the full estimate, contradicting the "Estimate only" banner right beside it
  // and the client's deposit-after-pricing model.
  const isPriced =
    order?.deposit_amount_kes !== null &&
    order?.deposit_amount_kes !== undefined;
  // Payment stays available on an INSTALLED order while a balance is still
  // owed (BL-29): a job can reach 'installed' with money outstanding — status
  // is advanced by staff independently of payment — and the customer must
  // still have a way to settle it. Only a cancelled order, or an unpriced
  // quote, has genuinely nothing to pay.
  // True whenever there is genuinely something to settle — independent of
  // *how* it can be paid. Feeds three different things below: the STK-push
  // button, the manual-paybill panel, and the "no payment method yet" notice.
  const paymentDue =
    order &&
    !isCancelled &&
    remaining > 0 &&
    (order.status !== "quoted" || isPriced);

  const canPay = MPESA_PAYMENTS_ENABLED && paymentDue;

  // Something is owed, but NEITHER payment channel is available — the STK
  // button is dormant and the paybill details aren't configured either. Say
  // so, rather than leaving a balance on screen with no way offered to pay it.
  const paymentDormantNotice = paymentDue && !MPESA_PAYMENTS_ENABLED && !paybill.isConfigured;

  // Mirrors the same calculation inside PaymentModal. Until the 40% deposit is
  // met, what the customer owes NOW is the outstanding deposit, not the whole
  // balance — the paybill instructions must quote the same figure the in-app
  // payment flow would, or the two disagree about what is due.
  const depositOutstanding = order
    ? Math.max(
        0,
        (parseFloat(order.deposit_amount_kes) || 0) -
          (parseFloat(order.paid_amount_kes) || 0),
      )
    : 0;

  const handlePaymentSuccess = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["order", id] });
    queryClient.invalidateQueries({ queryKey: ["orders"] });
  }, [queryClient, id]);

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="card text-center py-12">
        <svg
          className="w-12 h-12 mx-auto text-red-400 mb-4"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
          />
        </svg>
        <p className="text-red-400 mb-2">Order not found</p>
        <Link to="/orders" className="btn-ghost mt-4 inline-block">
          Back to Orders
        </Link>
      </div>
    );
  }

  return (
    <div>
      {/* Back navigation */}
      <button
        onClick={() => navigate("/orders")}
        className="flex items-center gap-2 text-silver-400 hover:text-warmwhite mb-6 text-sm transition-colors"
      >
        <svg
          className="w-4 h-4"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M15 19l-7-7 7-7"
          />
        </svg>
        Back to Orders
      </button>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <h2 className="text-3xl font-heading font-bold text-warmwhite">
              {order.reference_number}
            </h2>
            <span className={`badge badge-${order.status}`}>
              {statusLabels[order.status] || order.status}
            </span>
          </div>
          <p className="text-silver-400">{order.product_summary}</p>
        </div>

        {canPay && (
          <button
            onClick={() => setShowPayment(true)}
            className="btn-primary flex-shrink-0"
          >
            <svg
              className="w-4 h-4 mr-2"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z"
              />
            </svg>
            Pay {order.status === "quoted" ? "Deposit" : "Balance"}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left column: status stepper + timeline */}
        <div className="lg:col-span-2 space-y-6">
          {/* Status Stepper */}
          <div className="card">
            <h3 className="font-body text-sm font-medium text-silver-300 mb-4">
              Order Progress
            </h3>
            <StatusStepper
              currentStatus={order.status}
              isCancelled={isCancelled}
            />
          </div>

          {/* Timeline */}
          {order.timeline && order.timeline.length > 0 && (
            <div className="card">
              <h3 className="font-body text-sm font-medium text-silver-300 mb-4">
                Timeline
              </h3>
              <OrderTimeline events={order.timeline} />
            </div>
          )}

          {/* Dimensions / Notes */}
          {order.dimensions_notes && (
            <div className="card">
              <h3 className="font-body text-sm font-medium text-silver-300 mb-2">
                Dimensions & Notes
              </h3>
              <p className="text-sm text-silver-400 whitespace-pre-wrap">
                {order.dimensions_notes}
              </p>
            </div>
          )}
        </div>

        {/* Right column: order summary */}
        <div className="space-y-6">
          {/* Payment Summary */}
          <div className="card">
            <h3 className="font-body text-sm font-medium text-silver-300 mb-4">
              Payment Summary
            </h3>

            {/* Until an admin has priced it after the site visit, this figure is
                the customer's own calculator estimate — say so plainly rather
                than presenting it as a confirmed price. */}
            {order.status === "quoted" && (
              <div className="mb-4 p-3 rounded-md bg-gold/10 border border-gold/30">
                <p className="text-xs text-gold-400">
                  Estimate only — we&apos;ll confirm the final price after a site
                  visit. A 40% deposit starts the work.
                </p>
              </div>
            )}

            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-silver-400">
                  {order.status === "quoted" ? "Estimated Price" : "Total Price"}
                </span>
                <span className="text-warmwhite font-medium">
                  {formatKes(order.total_price_kes)}
                </span>
              </div>
              {/* Deposit required before work begins. Shown until it has been
                  met — after that the balance is the only figure that matters. */}
              {order.deposit_amount_kes > 0 &&
                parseFloat(order.paid_amount_kes) < order.deposit_amount_kes && (
                  <div className="flex justify-between text-sm">
                    <span className="text-silver-400">
                      Deposit to start (40%)
                    </span>
                    <span className="text-gold-400 font-medium">
                      {formatKes(order.deposit_amount_kes)}
                    </span>
                  </div>
                )}

              <div className="flex justify-between text-sm">
                <span className="text-silver-400">Paid</span>
                <span className="text-green-400">
                  {formatKes(order.paid_amount_kes)}
                </span>
              </div>
              <div className="border-t border-charcoal-600 pt-3 flex justify-between text-sm">
                <span className="text-silver-400">Remaining</span>
                <span
                  className={`font-medium ${remaining > 0 ? "text-amber-400" : "text-green-400"}`}
                >
                  {formatKes(remaining)}
                </span>
              </div>
            </div>

            {/* Payment progress bar */}
            <div className="mt-4">
              <div className="flex justify-between text-xs text-silver-500 mb-1">
                <span>Payment Progress</span>
                <span>
                  {order.total_price_kes > 0
                    ? Math.round(
                        (parseFloat(order.paid_amount_kes) /
                          parseFloat(order.total_price_kes)) *
                          100,
                      )
                    : 0}
                  %
                </span>
              </div>
              <div className="h-2 bg-charcoal-600 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    remaining === 0 ? "bg-green-500" : "bg-cobalt"
                  }`}
                  style={{
                    width: `${Math.min(
                      order.total_price_kes > 0
                        ? (parseFloat(order.paid_amount_kes) /
                            parseFloat(order.total_price_kes)) *
                            100
                        : 0,
                      100,
                    )}%`,
                  }}
                />
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2">
              <span className={`badge badge-${order.payment_status}`}>
                {paymentLabels[order.payment_status] || order.payment_status}
              </span>
            </div>

            {/* The in-app M-Pesa button is dormant (client hasn't gone live
                with Safaricom yet, BL-21) and the manual-paybill panel below
                is also unconfigured — so right now there is genuinely no way
                offered to pay. Say so rather than leaving a bare balance. */}
            {paymentDormantNotice && (
              <div className="mt-4 p-3 rounded-md bg-charcoal-700 border border-charcoal-600">
                <p className="text-xs text-silver-400">
                  Online payment isn&apos;t available yet. Call{" "}
                  <a
                    href="tel:0712916504"
                    className="text-cobalt-300 hover:text-cobalt-200"
                  >
                    0712916504
                  </a>{" "}
                  to arrange payment for this order.
                </p>
              </div>
            )}
          </div>

          {/* Manual paybill route — independent of the STK-push button above;
              gated on `paymentDue` (not `canPay`) so it can work even while
              the in-app M-Pesa flow stays dormant. Renders nothing at all
              until the paybill details are configured. */}
          {paymentDue && (
            <PaybillInstructions
              amountDue={depositOutstanding > 0 ? depositOutstanding : remaining}
              amountLabel={depositOutstanding > 0 ? "Deposit due" : "Balance due"}
              referenceNumber={order.reference_number}
            />
          )}

          {/* Order Details */}
          <div className="card">
            <h3 className="font-body text-sm font-medium text-silver-300 mb-4">
              Order Details
            </h3>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-silver-400">Reference</span>
                <span className="text-warmwhite">{order.reference_number}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-silver-400">Created</span>
                <span className="text-silver-300">
                  {formatDate(order.created_at)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-silver-400">Last Updated</span>
                <span className="text-silver-300">
                  {formatDate(order.updated_at)}
                </span>
              </div>
              {order.scheduled_installation_at && (
                <div className="flex justify-between">
                  <span className="text-silver-400">Installation</span>
                  <span className="text-cobalt-300">
                    {formatDate(order.scheduled_installation_at)}
                  </span>
                </div>
              )}
              {/* Who is fitting it, and how to reach them. Until now nothing
                  ever set assigned_technician_id and the API returned a
                  hardcoded null, so this could never appear. Audit log #50. */}
              {order.assigned_technician && (
                <div className="flex justify-between gap-3">
                  <span className="text-silver-400 flex-shrink-0">Installer</span>
                  {/* min-w-0 lets the value shrink and wrap; without it the name
                      and phone number were clipped at the card's edge. */}
                  <span className="text-right min-w-0">
                    <span className="text-silver-300 block break-words">
                      {order.assigned_technician.name}
                    </span>
                    {order.assigned_technician.phone && (
                      <a
                        href={`tel:${order.assigned_technician.phone}`}
                        className="text-cobalt-300 hover:text-cobalt text-xs"
                      >
                        {order.assigned_technician.phone}
                      </a>
                    )}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Documents — quotations/invoices the business has sent. Renders
              nothing at all until at least one exists; a draft the admin
              hasn't finished, or one that was voided, never shows up here. */}
          {documents.length > 0 && (
            <div className="card">
              <h3 className="font-body text-sm font-medium text-silver-300 mb-4">
                Documents
              </h3>
              <div className="space-y-2">
                {documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-md bg-charcoal-700"
                  >
                    <div className="min-w-0">
                      <p className="text-sm text-warmwhite font-medium">
                        {documentTypeLabels[doc.type] || doc.type} · {doc.number}
                      </p>
                      <p className="text-xs text-silver-500">
                        {formatKes(doc.grand_total_kes)} · {formatDate(doc.issued_at)}
                      </p>
                    </div>
                    <button
                      onClick={() => handleDownloadDocument(doc)}
                      disabled={downloadingDocId === doc.id}
                      className="btn-secondary text-xs py-1 px-3 flex-shrink-0 disabled:opacity-40"
                    >
                      {downloadingDocId === doc.id ? "Opening…" : "Download"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Payment Modal */}
      {showPayment && (
        <PaymentModal
          order={order}
          onClose={() => setShowPayment(false)}
          onSuccess={handlePaymentSuccess}
        />
      )}
    </div>
  );
}
