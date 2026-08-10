import { useState } from "react";
import paybill from "../config/payment.js";

/**
 * "How to pay your deposit" — step-by-step M-Pesa paybill instructions.
 *
 * WHY: the in-app M-Pesa prompt (STK push) needs a Safaricom shortcode owned by
 * the business, which is not in place yet. Meanwhile the business CAN receive
 * money through its bank's paybill — but until now nothing in the app told a
 * customer that, so an order could reach "deposit due" with no way for the
 * customer to actually pay it. This closes that gap without waiting on
 * Safaricom.
 *
 * Renders NOTHING when the paybill details are unconfigured (see
 * config/payment.js) — showing half-known payment numbers is worse than showing
 * none, because the customer would send money somewhere unrecoverable.
 */

function CopyableValue({ label, value }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard is blocked on insecure origins and in some mobile browsers.
      // The number is displayed as text regardless, so failing silently here
      // costs the customer nothing — they can still read and type it.
    }
  };

  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <span className="text-sm text-silver-400">{label}</span>
      <div className="flex items-center gap-2">
        {/* font-mono and tracking-wide because these are digits being copied by
            eye onto a phone keypad — legibility matters more than style here. */}
        <span className="font-mono text-base font-semibold text-warmwhite tracking-wide">
          {value}
        </span>
        <button
          type="button"
          onClick={copy}
          aria-label={`Copy ${label}`}
          className="text-silver-500 hover:text-warmwhite transition-colors p-1"
        >
          {copied ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
          )}
        </button>
      </div>
    </div>
  );
}

export default function PaybillInstructions({ amountDue, referenceNumber, amountLabel = "Amount" }) {
  if (!paybill.isConfigured) return null;

  const formattedAmount =
    typeof amountDue === "number" && amountDue > 0
      ? Math.round(amountDue).toLocaleString("en-KE")
      : null;

  return (
    <div className="card mt-6 border border-gold-700/40">
      <h3 className="text-lg font-heading font-bold text-warmwhite mb-1">
        Pay by M-Pesa Paybill
      </h3>
      <p className="text-sm text-silver-400 mb-4">
        Pay from your M-Pesa menu, then send us the confirmation message.
      </p>

      <div className="rounded-md bg-charcoal-700 px-4 py-2 divide-y divide-charcoal-600">
        <CopyableValue label="Business number" value={paybill.number} />
        <CopyableValue label="Account number" value={paybill.account} />
        {formattedAmount && (
          <CopyableValue label={amountLabel} value={formattedAmount} />
        )}
      </div>

      <ol className="mt-4 space-y-1.5 text-sm text-silver-300 list-decimal list-inside">
        <li>Open M-Pesa, choose <strong className="text-warmwhite">Lipa na M-Pesa</strong></li>
        <li>Choose <strong className="text-warmwhite">Pay Bill</strong></li>
        <li>Enter the business number and account number above</li>
        <li>Enter the amount and your M-Pesa PIN</li>
      </ol>

      {/* The account number identifies the BUSINESS, not this order — every
          customer pays to the same one. Without the reference, staff cannot
          tell which order a payment belongs to, so this instruction is what
          makes the money reconcilable rather than just received. */}
      <div className="mt-4 rounded-md bg-cobalt-900/30 border border-cobalt-700/40 px-4 py-3">
        <p className="text-sm text-silver-300">
          After paying, send your M-Pesa confirmation SMS to{" "}
          <a
            href={`tel:${paybill.businessPhone}`}
            className="text-cobalt-300 hover:text-cobalt-200 font-medium"
          >
            {paybill.businessPhone}
          </a>{" "}
          quoting your order reference{" "}
          <strong className="text-warmwhite font-mono">{referenceNumber}</strong>.
        </p>
        <p className="text-xs text-silver-500 mt-2">
          We confirm payments manually, so your order may take a short while to
          update. You will be notified once it does.
        </p>
      </div>
    </div>
  );
}
