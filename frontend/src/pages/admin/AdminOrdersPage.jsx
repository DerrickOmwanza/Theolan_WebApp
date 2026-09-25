import { useState, useEffect } from "react";
import {
  useQuery,
  useMutation,
  useQueryClient,
  keepPreviousData,
} from "@tanstack/react-query";
import { orderApi, paymentApi, technicianApi } from "../../services/api.js";
import LoadingSpinner from "../../components/LoadingSpinner.jsx";
import Pagination from "../../components/Pagination.jsx";
import { useAuth } from "../../contexts/AuthContext.jsx";
import usePageSize from "../../hooks/usePageSize.js";

// Without pagination this page silently showed only the backend's default
// 20 most recent orders — the 21st order was invisible to the admin.

const ORDER_STATUSES = [
  "quoted",
  "confirmed",
  "fabrication",
  "ready",
  "installed",
  "cancelled",
];

const statusLabels = {
  quoted: "Quoted",
  confirmed: "Confirmed",
  fabrication: "Fabrication",
  ready: "Ready",
  installed: "Installed",
  cancelled: "Cancelled",
};

const paymentLabels = {
  unpaid: "Unpaid",
  partially_paid: "Part Paid",
  deposit_received: "Deposit Paid",
  paid_in_full: "Paid in Full",
};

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

export default function AdminOrdersPage() {
  const { user } = useAuth();
  const [activeStatus, setActiveStatus] = useState("all");
  // 10 per page on phones, 20 from sm up — each record is a full-width
  // card on mobile, so 20 was a very long scroll.
  const ITEMS_PER_PAGE = usePageSize(10, 20);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [page, setPage] = useState(1);
  // Official-quote editing: which order is being priced, and the entered value
  const [pricingOrderId, setPricingOrderId] = useState(null);
  const [priceInput, setPriceInput] = useState("");
  // Manual payment recording (bank transfer / cheque / cash / direct paybill)
  const queryClient = useQueryClient();
  const [expandedOrderId, setExpandedOrderId] = useState(null);
  const [installOrderId, setInstallOrderId] = useState(null);
  const [installForm, setInstallForm] = useState({ date: "", technician_id: "" });
  const [payingOrderId, setPayingOrderId] = useState(null);
  const [payForm, setPayForm] = useState({
    amount_kes: "",
    method: "bank_transfer",
    reference: "",
  });
  // Documents (BL-27): which order's line-items/documents panel is open, and
  // the line items currently being edited for it.
  const [docsOrderId, setDocsOrderId] = useState(null);
  const [lineItemsDraft, setLineItemsDraft] = useState([]);
  const [downloadingDocId, setDownloadingDocId] = useState(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["admin-orders", activeStatus, page],
    queryFn: () =>
      orderApi.adminList({
        limit: ITEMS_PER_PAGE,
        offset: (page - 1) * ITEMS_PER_PAGE,
        ...(activeStatus !== "all" ? { status: activeStatus } : {}),
      }),
    enabled: !!user && user.role === "admin",
    placeholderData: keepPreviousData,
  });

  // Changing the status filter must reset to page 1, or filtering while on a
  // later page lands on an empty view.
  useEffect(() => {
    setPage(1);
  }, [activeStatus]);

  // Page size changes on rotation; without this you can be left
  // past the new final page.
  useEffect(() => {
    setPage(1);
  }, [ITEMS_PER_PAGE]);

  const updateStatusMutation = useMutation({
    // milestone_description is optional and feeds the timeline the CUSTOMER sees
    // on their order. Without it the backend falls back to a generic
    // "Status changed to X" entry.
    mutationFn: ({ orderId, status, milestone_description }) =>
      orderApi.adminUpdate(orderId, {
        status,
        ...(milestone_description ? { milestone_description } : {}),
      }),
    onSuccess: () => {
      setUpdatingOrderId(null);
      refetch();
    },
    onError: (err) => {
      setUpdatingOrderId(null);
      alert(err.response?.data?.error?.message || "Failed to update status");
    },
  });

  const pricingMutation = useMutation({
    mutationFn: ({ orderId, total_price_kes }) =>
      orderApi.adminUpdatePricing(orderId, { total_price_kes }),
    onSuccess: () => {
      setPricingOrderId(null);
      setPriceInput("");
      refetch();
    },
    onError: (err) => {
      alert(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          "Failed to save the official quote",
      );
    },
  });

  // Active technicians, for the installer dropdown.
  const { data: techData } = useQuery({
    queryKey: ["technicians"],
    queryFn: () => technicianApi.list(),
    enabled: !!user && user.role === "admin",
    staleTime: 5 * 60 * 1000,
  });
  const technicians = techData?.data?.data || [];

  const installMutation = useMutation({
    mutationFn: ({ orderId, payload }) =>
      orderApi.adminScheduleInstallation(orderId, payload),
    onSuccess: () => {
      setInstallOrderId(null);
      setInstallForm({ date: "", technician_id: "" });
      refetch();
    },
    onError: (err) => {
      alert(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          "Failed to schedule installation",
      );
    },
  });

  const handleScheduleInstall = (order) => {
    const payload = {};
    if (installForm.date) {
      payload.scheduled_installation_at = new Date(installForm.date).toISOString();
    }
    if (installForm.technician_id) {
      payload.technician_id = installForm.technician_id;
    }
    if (Object.keys(payload).length === 0) {
      alert("Set an installation date, an installer, or both.");
      return;
    }
    installMutation.mutate({ orderId: order.id, payload });
  };

  // Payment history for one order at a time, so a payment can be reversed.
  const { data: paymentsData, isLoading: paymentsLoading } = useQuery({
    queryKey: ["order-payments", expandedOrderId],
    queryFn: () => paymentApi.listForOrder(expandedOrderId),
    enabled: !!expandedOrderId,
  });
  const orderPayments = paymentsData?.data?.data || [];

  const reverseMutation = useMutation({
    mutationFn: ({ paymentId, reason }) =>
      paymentApi.reverse(paymentId, { reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["order-payments"] });
      refetch();
    },
    onError: (err) => {
      alert(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          "Failed to reverse the payment",
      );
    },
  });

  const handleReverse = (payment) => {
    const reason = prompt(
      `Reverse this payment of ${formatKes(payment.amount_kes)}?\n\n` +
        `THIS CORRECTS THE RECORD ONLY — it does NOT move any money.\n` +
        `Refunds must be arranged separately. M-Pesa payments into a till\n` +
        `cannot be reversed by the business; the customer must contact\n` +
        `Safaricom, who verify with the till holder.\n\n` +
        `Give a reason — recorded permanently and shown on the customer's\n` +
        `order timeline.\n\n` +
        `e.g. "Cheque returned unpaid", "Safaricom reversed the transaction", ` +
        `"Recorded in error"`,
      "",
    );
    if (reason === null) return; // cancelled the prompt
    if (reason.trim().length < 3) {
      alert("A reason is required to reverse a payment.");
      return;
    }
    reverseMutation.mutate({ paymentId: payment.id, reason: reason.trim() });
  };

  // Line items for whichever order's Documents panel is open. Queried only
  // while the panel is open — not fetched for every order in the list.
  const { data: lineItemsData, isLoading: lineItemsLoading } = useQuery({
    queryKey: ["order-line-items", docsOrderId],
    queryFn: () => orderApi.adminListLineItems(docsOrderId),
    enabled: !!docsOrderId,
  });
  const savedLineItems = lineItemsData?.data?.data || [];

  // Re-sync the editable draft whenever the panel opens on a different order,
  // or after a save re-fetches — NOT on every keystroke (the draft is local
  // state from then on). An empty order starts with one blank row so there is
  // always something to type into.
  useEffect(() => {
    if (!docsOrderId) return;
    setLineItemsDraft(
      savedLineItems.length > 0
        ? savedLineItems.map((item) => ({
            description: item.description,
            quantity: String(item.quantity),
            unit: item.unit || "",
            unit_price_kes: String(item.unit_price_kes),
          }))
        : [{ description: "", quantity: "", unit: "", unit_price_kes: "" }],
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docsOrderId, lineItemsData]);

  const { data: documentsData, isLoading: documentsLoading } = useQuery({
    queryKey: ["order-documents", docsOrderId],
    queryFn: () => orderApi.adminListDocuments(docsOrderId),
    enabled: !!docsOrderId,
  });
  const orderDocuments = documentsData?.data?.data || [];

  const saveLineItemsMutation = useMutation({
    mutationFn: ({ orderId, items }) => orderApi.adminReplaceLineItems(orderId, items),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["order-line-items", docsOrderId] });
    },
    onError: (err) => {
      alert(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          "Failed to save the line items",
      );
    },
  });

  const generateDocumentMutation = useMutation({
    mutationFn: ({ orderId, type }) => orderApi.adminGenerateDocument(orderId, { type }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["order-documents", docsOrderId] });
    },
    onError: (err) => {
      alert(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          "Failed to generate the document",
      );
    },
  });

  const voidDocumentMutation = useMutation({
    mutationFn: ({ orderId, documentId }) => orderApi.adminVoidDocument(orderId, documentId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["order-documents", docsOrderId] });
    },
    onError: (err) => {
      alert(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          "Failed to void the document",
      );
    },
  });

  const sendDocumentMutation = useMutation({
    mutationFn: ({ orderId, documentId }) => orderApi.adminSendDocument(orderId, documentId),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["order-documents", docsOrderId] });
      if (res.data?.emailSent === false) {
        alert(
          "Marked as sent, but the email itself failed — check the customer's " +
            "email address and the mail service, then try again.",
        );
      }
    },
    onError: (err) => {
      alert(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          "Failed to send the document",
      );
    },
  });

  const updateLineItemField = (index, field, value) => {
    setLineItemsDraft((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    );
  };

  const addLineItemRow = () => {
    setLineItemsDraft((prev) => [
      ...prev,
      { description: "", quantity: "", unit: "", unit_price_kes: "" },
    ]);
  };

  const removeLineItemRow = (index) => {
    setLineItemsDraft((prev) => prev.filter((_, i) => i !== index));
  };

  // A unit is a label (sqm, m², pcs) — never a number. The document prints
  // "quantity unit", so a number typed into the Unit box came out as "1 6" on a real
  // quotation. The API refuses it too (audit #133); this catches it before saving.
  const isNumberOnlyUnit = (unit) => /^[\d\s.,]+$/.test(unit || "");

  const draftGrandTotal = lineItemsDraft.reduce((sum, row) => {
    const qty = Number(row.quantity) || 0;
    const price = Number(row.unit_price_kes) || 0;
    return sum + qty * price;
  }, 0);

  const handleSaveLineItems = (order) => {
    if (lineItemsDraft.some((row) => isNumberOnlyUnit(row.unit))) {
      alert(
        "A line has a number in the Unit box. The unit is a word such as sqm, m² or pcs — " +
          "put the number in the Qty box instead.",
      );
      return;
    }

    const items = lineItemsDraft
      .filter(
        (row) =>
          row.description.trim() && Number(row.quantity) > 0 && row.unit_price_kes !== "",
      )
      .map((row) => ({
        description: row.description.trim(),
        quantity: Number(row.quantity),
        unit: row.unit.trim() || undefined,
        unit_price_kes: Number(row.unit_price_kes),
      }));

    if (items.length === 0) {
      alert("Add at least one line item with a description, quantity and price.");
      return;
    }

    saveLineItemsMutation.mutate({ orderId: order.id, items });
  };

  const handleGenerateDocument = (order, type) => {
    const label = type === "invoice" ? "an invoice" : "a quotation";
    if (
      !confirm(
        `Generate ${label} for ${order.reference_number}?\n\n` +
          `This assigns a permanent document number that will not be reused, ` +
          `from the line items currently saved.`,
      )
    ) {
      return;
    }
    generateDocumentMutation.mutate({ orderId: order.id, type });
  };

  const handleVoidDocument = (order, doc) => {
    if (
      !confirm(
        `Void ${doc.number}?\n\nIts number is retained, not reused — this is the ` +
          `correction path, the same as crossing out a paper quotation.`,
      )
    ) {
      return;
    }
    voidDocumentMutation.mutate({ orderId: order.id, documentId: doc.id });
  };

  const handleSendDocument = (order, doc) => {
    if (
      !confirm(
        `Email ${doc.number} to the customer as a PDF attachment?\n\n` +
          `This is the delivery step — it will show on their order page once sent.`,
      )
    ) {
      return;
    }
    sendDocumentMutation.mutate({ orderId: order.id, documentId: doc.id });
  };

  const handleDownloadPdf = async (order, doc) => {
    setDownloadingDocId(doc.id);
    try {
      const res = await orderApi.adminDownloadDocumentPdf(order.id, doc.id);
      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      // Give the new tab time to load the blob before releasing it.
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      alert(
        err.response?.data?.error?.message || "Failed to download the PDF. Try again.",
      );
    } finally {
      setDownloadingDocId(null);
    }
  };

  const closePayForm = () => {
    setPayingOrderId(null);
    setPayForm({ amount_kes: "", method: "bank_transfer", reference: "" });
  };

  const paymentMutation = useMutation({
    mutationFn: ({ orderId, amount_kes, method, reference }) =>
      paymentApi.recordManual({
        order_id: orderId,
        amount_kes: Number(amount_kes),
        method,
        ...(reference ? { reference } : {}),
      }),
    onSuccess: () => {
      closePayForm();
      refetch();
    },
    onError: (err) => {
      alert(
        err.response?.data?.error?.message ||
          err.response?.data?.message ||
          "Failed to record the payment",
      );
    },
  });

  const handleRecordPayment = (order) => {
    const amount = Number(payForm.amount_kes);
    if (!amount || amount <= 0) return;

    const outstanding =
      Number(order.total_price_kes) - Number(order.paid_amount_kes || 0);
    if (amount > outstanding) {
      alert(
        `That exceeds the outstanding balance of ${formatKes(outstanding)}. ` +
          `The server would reject it.`,
      );
      return;
    }

    paymentMutation.mutate({
      orderId: order.id,
      amount_kes: amount,
      method: payForm.method,
      reference: payForm.reference.trim(),
    });
  };

  const handleSavePricing = (orderId) => {
    const total = Number(priceInput);
    if (!total || total <= 0) return;
    if (
      !confirm(
        `Set the official price to KES ${total.toLocaleString()}?\n\n` +
          `Deposit (40%): KES ${Math.round(total * 0.4).toLocaleString()}\n\n` +
          `The customer will see this as their confirmed quote.`,
      )
    ) {
      return;
    }
    pricingMutation.mutate({ orderId, total_price_kes: total });
  };

  const orders = data?.data?.data || [];
  // total lives under data.pagination.total, not data.total
  const total = data?.data?.pagination?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / ITEMS_PER_PAGE));

  const handleStatusChange = (orderId, newStatus) => {
    if (!confirm(`Change order status to ${statusLabels[newStatus]}?`)) return;

    // Uses prompt() to match this page's existing confirm()/alert() idiom.
    // Cancelling the prompt returns null — treated as "no note", not as
    // abandoning the status change the admin already confirmed.
    const note = prompt(
      `Optional note for the customer (appears on their order timeline).\n\n` +
        `e.g. "Frames cut, powder-coating scheduled for Tuesday"\n\n` +
        `Leave blank to use the default "Status changed to ${statusLabels[newStatus]}".`,
      "",
    );

    setUpdatingOrderId(orderId);
    updateStatusMutation.mutate({
      orderId,
      status: newStatus,
      milestone_description: note?.trim() || undefined,
    });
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

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h2 className="text-3xl font-heading font-bold text-warmwhite mb-2">
            Orders Management
          </h2>
          <p className="text-silver-400">View and update all client orders</p>
        </div>
        <div className="text-sm text-silver-500">
          {total} order{total !== 1 ? "s" : ""}
          {totalPages > 1 && ` · page ${page} of ${totalPages}`}
        </div>
      </div>

      {/* Status filter tabs */}
      <div className="filter-tabs">
        <button
          onClick={() => setActiveStatus("all")}
          className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
            activeStatus === "all"
              ? "bg-cobalt text-white"
              : "bg-charcoal-700 text-silver-400 hover:text-warmwhite hover:bg-charcoal-600"
          }`}
        >
          All
        </button>
        {ORDER_STATUSES.map((status) => (
          <button
            key={status}
            onClick={() => setActiveStatus(status)}
            className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
              activeStatus === status
                ? "bg-cobalt text-white"
                : "bg-charcoal-700 text-silver-400 hover:text-warmwhite hover:bg-charcoal-600"
            }`}
          >
            {statusLabels[status]}
          </button>
        ))}
      </div>

      {/* Orders list */}
      {orders.length === 0 ? (
        <div className="card text-center py-12">
          <p className="text-silver-400">No orders found</p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <div key={order.id} className="card">
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                {/* Order info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 mb-2">
                    <span className="text-warmwhite font-medium">
                      {order.reference_number}
                    </span>
                    <span className={`badge badge-${order.status}`}>
                      {statusLabels[order.status] || order.status}
                    </span>
                    <span className={`badge badge-${order.payment_status}`}>
                      {paymentLabels[order.payment_status] ||
                        order.payment_status}
                    </span>
                  </div>
                  <p className="text-sm text-silver-300 mb-1 truncate">
                    {order.product_summary}
                  </p>
                  {/* Two labelled columns on a phone, one inline row from sm up.
                      Unlabelled figures separated only by spaces wrapped
                      mid-thought on a narrow card — "KES 50  Paid: KES 5" broke
                      in the wrong place and the bare total read as a mystery
                      number. */}
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-silver-500 sm:flex sm:flex-wrap sm:items-center">
                    <span>
                      <span className="sm:hidden text-silver-600">Total: </span>
                      {formatKes(order.total_price_kes)}
                      {order.status === "quoted" && (
                        <span className="ml-1 text-gold-400">(estimate)</span>
                      )}
                    </span>
                    <span>Paid: {formatKes(order.paid_amount_kes)}</span>
                    <span className="col-span-2 sm:col-auto">
                      Created: {formatDate(order.created_at)}
                    </span>
                  </div>

                  {/* Official quote — only while still a quote. Once confirmed,
                      the customer has committed and pricing is locked. */}
                  {order.status === "quoted" && (
                    <div className="mt-3 pt-3 border-t border-charcoal-700">
                      {pricingOrderId === order.id ? (
                        <div className="flex flex-wrap items-end gap-3">
                          <div>
                            <label className="input-label text-xs">
                              Official total (KES)
                            </label>
                            <input
                              type="number"
                              min="1"
                              step="1"
                              value={priceInput}
                              onChange={(e) => setPriceInput(e.target.value)}
                              placeholder={order.total_price_kes}
                              className="input-field py-1 px-2 text-sm w-40"
                            />
                          </div>
                          <div className="text-xs text-silver-500 pb-2">
                            Deposit (40%):{" "}
                            <span className="text-warmwhite">
                              {priceInput > 0
                                ? formatKes(Math.round(Number(priceInput) * 0.4))
                                : "—"}
                            </span>
                          </div>
                          <button
                            onClick={() => handleSavePricing(order.id)}
                            disabled={
                              !priceInput ||
                              Number(priceInput) <= 0 ||
                              pricingMutation.isPending
                            }
                            className="btn-primary text-xs py-1 px-3 disabled:opacity-40"
                          >
                            {pricingMutation.isPending ? "Saving..." : "Save Quote"}
                          </button>
                          <button
                            onClick={() => {
                              setPricingOrderId(null);
                              setPriceInput("");
                            }}
                            className="btn-secondary text-xs py-1 px-3"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            setPricingOrderId(order.id);
                            setPriceInput(order.total_price_kes ?? "");
                          }}
                          className="btn-secondary text-xs py-1 px-3"
                        >
                          Set Official Quote
                        </button>
                      )}
                    </div>
                  )}

                  {/* Documents (BL-27): line items + generated quotation /
                      invoice. Available on any non-cancelled order — pricing
                      may be revisited, so this isn't locked to 'quoted'. */}
                  {order.status !== "cancelled" && (
                    <div className="mt-3 pt-3 border-t border-charcoal-700">
                      <button
                        onClick={() =>
                          setDocsOrderId(docsOrderId === order.id ? null : order.id)
                        }
                        className="text-xs text-cobalt-300 hover:text-cobalt"
                      >
                        {docsOrderId === order.id ? "Hide" : "Manage"} Documents
                      </button>

                      {docsOrderId === order.id && (
                        <div className="mt-3 space-y-4 bg-charcoal-800 rounded-lg p-3">
                          {/* Line items editor */}
                          <div>
                            <p className="input-label text-xs mb-2">Line Items</p>
                            <p className="text-[11px] text-silver-500 mb-2">
                              Each row: <strong>Description</strong> · <strong>Qty</strong> (a number,
                              e.g. 6) · <strong>Unit</strong> (a word, e.g. sqm or pcs — not a number) ·{" "}
                              <strong>Price per unit</strong> (KES). It prints as &quot;6 sqm&quot;.
                            </p>
                            {lineItemsLoading ? (
                              <p className="text-xs text-silver-500">Loading…</p>
                            ) : (
                              <div className="space-y-2">
                                {lineItemsDraft.map((row, index) => (
                                  <div
                                    key={index}
                                    className="flex flex-wrap items-start gap-2"
                                  >
                                    <input
                                      type="text"
                                      value={row.description}
                                      onChange={(e) =>
                                        updateLineItemField(
                                          index,
                                          "description",
                                          e.target.value,
                                        )
                                      }
                                      placeholder="Description — e.g. Supply and installation of 10mm clear tempered glass"
                                      className="input-field py-1 px-2 text-xs flex-1 min-w-[200px]"
                                    />
                                    <input
                                      type="number"
                                      min="0"
                                      step="0.01"
                                      value={row.quantity}
                                      onChange={(e) =>
                                        updateLineItemField(
                                          index,
                                          "quantity",
                                          e.target.value,
                                        )
                                      }
                                      placeholder="Qty"
                                      className="input-field py-1 px-2 text-xs w-20"
                                    />
                                    <input
                                      type="text"
                                      value={row.unit}
                                      onChange={(e) =>
                                        updateLineItemField(index, "unit", e.target.value)
                                      }
                                      placeholder="Unit: sqm, pcs…"
                                      aria-label="Unit — a word such as sqm or pcs, not a number"
                                      className="input-field py-1 px-2 text-xs w-28"
                                    />
                                    <input
                                      type="number"
                                      min="0"
                                      step="0.01"
                                      value={row.unit_price_kes}
                                      onChange={(e) =>
                                        updateLineItemField(
                                          index,
                                          "unit_price_kes",
                                          e.target.value,
                                        )
                                      }
                                      placeholder="Price/unit (KES)"
                                      className="input-field py-1 px-2 text-xs w-32"
                                    />
                                    <button
                                      onClick={() => removeLineItemRow(index)}
                                      disabled={lineItemsDraft.length === 1}
                                      className="text-red-400 hover:text-red-300 disabled:opacity-30 text-xs px-2"
                                      title="Remove row"
                                    >
                                      ✕
                                    </button>
                                    {isNumberOnlyUnit(row.unit) && (
                                      <p className="w-full text-[11px] text-red-400">
                                        Unit should be a word like sqm or pcs. Put the number
                                        &quot;{row.unit.trim()}&quot; in the Qty box.
                                      </p>
                                    )}
                                  </div>
                                ))}
                                <div className="flex items-center justify-between pt-1">
                                  <button
                                    onClick={addLineItemRow}
                                    className="btn-secondary text-xs py-1 px-3"
                                  >
                                    + Add Item
                                  </button>
                                  <span className="text-xs text-silver-400">
                                    Total: {formatKes(draftGrandTotal)}
                                  </span>
                                </div>
                                <button
                                  onClick={() => handleSaveLineItems(order)}
                                  disabled={saveLineItemsMutation.isPending}
                                  className="btn-primary text-xs py-1 px-3 disabled:opacity-40"
                                >
                                  {saveLineItemsMutation.isPending
                                    ? "Saving…"
                                    : "Save Line Items"}
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Generate */}
                          <div className="pt-3 border-t border-charcoal-700">
                            <p className="input-label text-xs mb-2">Generate</p>
                            {savedLineItems.length === 0 ? (
                              <p className="text-xs text-silver-500">
                                Save at least one line item first.
                              </p>
                            ) : (
                              <div className="flex flex-wrap gap-2">
                                <button
                                  onClick={() => handleGenerateDocument(order, "quotation")}
                                  disabled={generateDocumentMutation.isPending}
                                  className="btn-secondary text-xs py-1 px-3 disabled:opacity-40"
                                >
                                  Generate Quotation
                                </button>
                                <button
                                  onClick={() => handleGenerateDocument(order, "invoice")}
                                  disabled={generateDocumentMutation.isPending}
                                  className="btn-secondary text-xs py-1 px-3 disabled:opacity-40"
                                >
                                  Generate Invoice
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Generated documents */}
                          <div className="pt-3 border-t border-charcoal-700">
                            <p className="input-label text-xs mb-2">
                              Documents Issued
                            </p>
                            {documentsLoading ? (
                              <p className="text-xs text-silver-500">Loading…</p>
                            ) : orderDocuments.length === 0 ? (
                              <p className="text-xs text-silver-500">
                                None generated yet.
                              </p>
                            ) : (
                              <div className="space-y-2">
                                {orderDocuments.map((doc) => (
                                  <div
                                    key={doc.id}
                                    className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs bg-charcoal-700 rounded px-3 py-2"
                                  >
                                    <span className="text-warmwhite font-medium">
                                      {doc.number}
                                    </span>
                                    <span className="text-silver-400 capitalize">
                                      {doc.type}
                                    </span>
                                    <span
                                      className={
                                        doc.status === "void"
                                          ? "text-red-400"
                                          : doc.status === "draft"
                                            ? "text-silver-400"
                                            : "text-green-400"
                                      }
                                    >
                                      {doc.status}
                                    </span>
                                    <span className="text-silver-300">
                                      {formatKes(doc.grand_total_kes)}
                                    </span>
                                    <span className="text-silver-500">
                                      {formatDate(doc.issued_at)}
                                    </span>
                                    {doc.status !== "void" && (
                                      <button
                                        onClick={() => handleSendDocument(order, doc)}
                                        disabled={
                                          sendDocumentMutation.isPending &&
                                          sendDocumentMutation.variables?.documentId === doc.id
                                        }
                                        className="ml-auto text-green-400 hover:text-green-300 disabled:opacity-40"
                                      >
                                        {sendDocumentMutation.isPending &&
                                        sendDocumentMutation.variables?.documentId === doc.id
                                          ? "Sending…"
                                          : doc.status === "draft"
                                            ? "Send"
                                            : "Resend"}
                                      </button>
                                    )}
                                    <button
                                      onClick={() => handleDownloadPdf(order, doc)}
                                      disabled={downloadingDocId === doc.id}
                                      className={`text-cobalt-300 hover:text-cobalt disabled:opacity-40 ${
                                        doc.status === "void" ? "ml-auto" : ""
                                      }`}
                                    >
                                      {downloadingDocId === doc.id
                                        ? "Opening…"
                                        : "Download PDF"}
                                    </button>
                                    {doc.status !== "void" && (
                                      <button
                                        onClick={() => handleVoidDocument(order, doc)}
                                        disabled={voidDocumentMutation.isPending}
                                        className="text-red-400 hover:text-red-300 disabled:opacity-40"
                                      >
                                        Void
                                      </button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Record a payment received outside the app. Hidden once the
                      order is fully paid or cancelled — nothing left to record. */}
                  {order.status !== "cancelled" &&
                    order.payment_status !== "paid_in_full" && (
                      <div className="mt-3 pt-3 border-t border-charcoal-700">
                        {payingOrderId === order.id ? (
                          <div className="flex flex-wrap items-end gap-3">
                            <div>
                              <label className="input-label text-xs">
                                Amount (KES)
                              </label>
                              <input
                                type="number"
                                min="1"
                                step="1"
                                value={payForm.amount_kes}
                                onChange={(e) =>
                                  setPayForm({ ...payForm, amount_kes: e.target.value })
                                }
                                className="input-field py-1 px-2 text-sm w-32"
                              />
                            </div>
                            <div>
                              <label className="input-label text-xs">Method</label>
                              <select
                                value={payForm.method}
                                onChange={(e) =>
                                  setPayForm({ ...payForm, method: e.target.value })
                                }
                                className="input-field py-1 px-2 text-sm"
                              >
                                <option value="bank_transfer">Bank transfer</option>
                                <option value="cheque">Cheque</option>
                                <option value="cash">Cash</option>
                                <option value="mpesa">M-Pesa / Paybill</option>
                              </select>
                            </div>
                            <div>
                              <label className="input-label text-xs">
                                Reference (optional)
                              </label>
                              <input
                                type="text"
                                value={payForm.reference}
                                onChange={(e) =>
                                  setPayForm({ ...payForm, reference: e.target.value })
                                }
                                placeholder="Cheque no. / bank ref"
                                className="input-field py-1 px-2 text-sm w-44"
                              />
                            </div>
                            <button
                              onClick={() => handleRecordPayment(order)}
                              disabled={
                                !payForm.amount_kes ||
                                Number(payForm.amount_kes) <= 0 ||
                                paymentMutation.isPending
                              }
                              className="btn-primary text-xs py-1 px-3 disabled:opacity-40"
                            >
                              {paymentMutation.isPending ? "Saving..." : "Record"}
                            </button>
                            <button
                              onClick={closePayForm}
                              className="btn-secondary text-xs py-1 px-3"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-3">
                            <button
                              onClick={() => {
                                setPayingOrderId(order.id);
                                setPayForm({
                                  amount_kes: "",
                                  method: "bank_transfer",
                                  reference: "",
                                });
                              }}
                              className="btn-secondary text-xs py-1 px-3"
                            >
                              Record Payment
                            </button>
                            <span className="text-xs text-silver-500">
                              Outstanding:{" "}
                              {formatKes(
                                Number(order.total_price_kes) -
                                  Number(order.paid_amount_kes || 0),
                              )}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                  {/* Installation scheduling — offered once the job is real
                      (past 'quoted') and not cancelled. */}
                  {order.status !== "quoted" && order.status !== "cancelled" && (
                    <div className="mt-3 pt-3 border-t border-charcoal-700">
                      {installOrderId === order.id ? (
                        <div className="flex flex-wrap items-end gap-3">
                          <div>
                            <label className="input-label text-xs">
                              Installation date &amp; time
                            </label>
                            <input
                              type="datetime-local"
                              value={installForm.date}
                              onChange={(e) =>
                                setInstallForm({ ...installForm, date: e.target.value })
                              }
                              className="input-field py-1 px-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="input-label text-xs">Installer</label>
                            <select
                              value={installForm.technician_id}
                              onChange={(e) =>
                                setInstallForm({
                                  ...installForm,
                                  technician_id: e.target.value,
                                })
                              }
                              className="input-field py-1 px-2 text-sm"
                            >
                              <option value="">Not assigned</option>
                              {technicians.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <button
                            onClick={() => handleScheduleInstall(order)}
                            disabled={installMutation.isPending}
                            className="btn-primary text-xs py-1 px-3 disabled:opacity-40"
                          >
                            {installMutation.isPending ? "Saving..." : "Save"}
                          </button>
                          <button
                            onClick={() => {
                              setInstallOrderId(null);
                              setInstallForm({ date: "", technician_id: "" });
                            }}
                            className="btn-secondary text-xs py-1 px-3"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-3">
                          <button
                            onClick={() => {
                              setInstallOrderId(order.id);
                              setInstallForm({
                                date: order.scheduled_installation_at
                                  ? new Date(order.scheduled_installation_at)
                                      .toISOString()
                                      .slice(0, 16)
                                  : "",
                                technician_id: order.assigned_technician?.id || "",
                              });
                            }}
                            className="btn-secondary text-xs py-1 px-3"
                          >
                            {order.scheduled_installation_at
                              ? "Edit Installation"
                              : "Schedule Installation"}
                          </button>
                          {order.scheduled_installation_at && (
                            <span className="text-xs text-silver-500">
                              {formatDate(order.scheduled_installation_at)}
                              {order.assigned_technician?.name &&
                                ` · ${order.assigned_technician.name}`}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Payment history — needed so a bounced cheque or reversed
                      M-Pesa payment can be undone. */}
                  {Number(order.paid_amount_kes) > 0 && (
                    <div className="mt-3 pt-3 border-t border-charcoal-700">
                      <button
                        onClick={() =>
                          setExpandedOrderId(
                            expandedOrderId === order.id ? null : order.id,
                          )
                        }
                        className="text-xs text-cobalt-300 hover:text-cobalt"
                      >
                        {expandedOrderId === order.id ? "Hide" : "View"} payments
                      </button>

                      {expandedOrderId === order.id && (
                        <div className="mt-2 space-y-2">
                          {paymentsLoading ? (
                            <p className="text-xs text-silver-500">Loading…</p>
                          ) : orderPayments.length === 0 ? (
                            <p className="text-xs text-silver-500">
                              No payment records.
                            </p>
                          ) : (
                            orderPayments.map((p) => (
                              <div
                                key={p.id}
                                className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs bg-charcoal-800 rounded px-3 py-2"
                              >
                                <span className="text-warmwhite font-medium">
                                  {formatKes(p.amount_kes)}
                                </span>
                                <span className="text-silver-400 capitalize">
                                  {p.method?.replace(/_/g, " ")}
                                </span>
                                <span
                                  className={
                                    p.status === "success"
                                      ? "text-green-400"
                                      : p.status === "reversed"
                                        ? "text-red-400"
                                        : "text-silver-500"
                                  }
                                >
                                  {p.status}
                                </span>
                                {p.reference && (
                                  <span className="text-silver-500">
                                    {p.reference}
                                  </span>
                                )}
                                {p.status === "success" && (
                                  <button
                                    onClick={() => handleReverse(p)}
                                    disabled={reverseMutation.isPending}
                                    className="ml-auto text-red-400 hover:text-red-300 disabled:opacity-40"
                                  >
                                    Reverse
                                  </button>
                                )}
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Status actions.
                    w-full on mobile: .input-field is `w-full`, and inside a
                    `flex-shrink-0` wrapper in a flex COLUMN that resolved
                    against a content-sized parent, so the select spilled past
                    the right edge of the card. Only pin it to content width
                    from lg up, where the row is horizontal. */}
                <div className="w-full lg:w-auto lg:flex-shrink-0">
                  <select
                    value={order.status}
                    onChange={(e) =>
                      handleStatusChange(order.id, e.target.value)
                    }
                    disabled={updatingOrderId === order.id}
                    className="input-field py-1 px-2 text-sm"
                  >
                    {ORDER_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {statusLabels[status]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Pagination page={page} totalPages={totalPages} onChange={setPage} />
    </div>
  );
}
