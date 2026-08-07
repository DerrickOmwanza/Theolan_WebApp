/**
 * Masking helpers for anything written to logs.
 *
 * WHY: Render's logs are readable by anyone with dashboard access, are retained
 * outside our control, and are not covered by the retention limits the Data
 * Protection Act expects of personal data. Phone numbers and email addresses
 * were being written in full across ~18 log lines, and one line printed a live
 * OTP code. Audit log #61.
 *
 * The aim is NOT to make logs useless. A masked value still lets you correlate
 * events for one customer within a session, and `userId` — already logged
 * alongside in most places — remains the reliable identifier for support work.
 *
 * Rule of thumb: log an ID, not an identity. Never log a credential, an OTP or
 * a message body.
 */

/**
 * +254712345678 -> +254***678
 *
 * Keeps the country code and last three digits: enough to recognise a number
 * you already have in front of you, not enough to be a contact list.
 */
export const maskPhone = (phone) => {
  if (!phone || typeof phone !== 'string') return phone;
  const trimmed = phone.trim();
  if (trimmed.length < 7) return '***';
  return `${trimmed.slice(0, 4)}***${trimmed.slice(-3)}`;
};

/**
 * john.doe@example.com -> j***@example.com
 *
 * The domain is kept because it is useful when diagnosing delivery problems
 * (a whole domain bouncing looks very different from one address).
 */
export const maskEmail = (email) => {
  if (!email || typeof email !== 'string' || !email.includes('@')) return email;
  const [local, domain] = email.split('@');
  if (!local) return `***@${domain}`;
  return `${local[0]}***@${domain}`;
};

export default { maskPhone, maskEmail };
