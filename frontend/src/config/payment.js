/**
 * Bank paybill details for customers paying a deposit manually.
 *
 * WHY THIS IS CONFIGURATION AND NOT A CONSTANT:
 *
 * These numbers are shown to real customers who then send real money. If they
 * are wrong, the money goes somewhere else and there is no undo — this is the
 * one place in the app where a typo has an irreversible financial cost.
 *
 * At the time of writing the business had registered Co-op Bank's MCollection
 * service and been given a code, but which paybill it pairs with was NOT
 * confirmed:
 *   - Paybill 400200 expects a 14-digit Co-op ACCOUNT NUMBER starting 011
 *   - Paybill 400222 expects the short MCollection BUSINESS CODE
 * The registration email quoted a 7-digit code, which fits 400222 rather than
 * 400200. Rather than guess, the values live here and the UI shows nothing
 * until they are filled in.
 *
 * TO GO LIVE: set these in Vercel → Project → Settings → Environment Variables,
 * then redeploy. No code change is needed.
 *
 *   VITE_PAYBILL_NUMBER   e.g. 400222
 *   VITE_PAYBILL_ACCOUNT  e.g. 1118887
 *   VITE_BUSINESS_PHONE   fallback contact shown while the above are unset
 */

const clean = (value) => {
  const trimmed = (value ?? "").trim();
  // Guard against a variable that exists but was never filled in — a literal
  // "undefined" string or a leftover placeholder is worse than nothing, because
  // it looks deliberate to the customer.
  if (!trimmed || trimmed.toLowerCase() === "undefined") return "";
  return trimmed;
};

const paybillNumber = clean(import.meta.env.VITE_PAYBILL_NUMBER);
const paybillAccount = clean(import.meta.env.VITE_PAYBILL_ACCOUNT);
const businessPhone = clean(import.meta.env.VITE_BUSINESS_PHONE) || "0712916504";

export const paybill = {
  number: paybillNumber,
  account: paybillAccount,
  businessPhone,
  // BOTH are required. A paybill number without an account number sends money
  // into the bank's suspense account, which is harder to recover than a payment
  // that was never made — so half-configured must behave as not configured.
  isConfigured: Boolean(paybillNumber && paybillAccount),
};

export default paybill;
