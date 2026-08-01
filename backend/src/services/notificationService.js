import { sendSMS } from './smsService.js';
import EmailService from './emailService.js';
import logger from '../middlewares/logger.js';

/**
 * Deliver a customer notification over their chosen channel, with an email
 * rescue whenever SMS cannot be delivered.
 *
 * WHY THIS EXISTS:
 * Africa's Talking REFUSES Safaricom-destined messages at the API boundary —
 * never logged, never billed, no error surfaced (audit log #34). Roughly two
 * thirds of the Kenyan market is on Safaricom, so an SMS-only notification
 * reaches a minority of customers and silently fails for the rest.
 *
 * Behaviour:
 *   1. preferred channel is 'email' and an address is on file  → email
 *   2. otherwise                                               → SMS
 *   3. SMS did not send and an address exists                  → email rescue
 *
 * Step 3 is what covers Safaricom customers who chose SMS: an email instead of
 * silence.
 *
 * EXTRACTED from bookingService (#46) so ORDERS can use it too. Payment
 * confirmations were calling sendSMS directly, so Safaricom customers were told
 * nothing when their money was received — the same bug the booking flow had.
 *
 * NOTE: 'whatsapp' is NO LONGER offered — it was removed from the booking form
 * and from the API's accepted values in #51, because there was no integration
 * behind it. This function still treats it as SMS (with the email rescue) for
 * the LEGACY bookings that already hold that value; the database constraint
 * still permits it for the same reason. Do not re-offer it without a real
 * WhatsApp Business integration.
 *
 * Never throws. A failed notification must never fail the operation that
 * triggered it.
 *
 * @param {Object} args
 * @param {Object} args.user - must have phone; email optional
 * @param {string} [args.contactMethod] - 'sms' | 'email' | 'whatsapp'
 * @param {string} args.subject - email subject
 * @param {string} args.heading - email heading
 * @param {string} args.text - the message body, identical on both channels
 * @returns {Promise<{channel: string}>} channel actually used, or 'none'
 */
export const notifyClient = async ({ user, contactMethod, subject, heading, text }) => {
  if (!user) return { channel: 'none' };

  const emailPayload = { subject, heading, body: text };
  const hasEmail = !!user.email;

  if (contactMethod === 'email' && hasEmail) {
    const result = await EmailService.sendBookingNotice(user.email, emailPayload);
    if (result.success) return { channel: 'email' };
    logger.warn('Preferred email notification failed, falling back to SMS', {
      userId: user.id
    });
  }

  const sms = await sendSMS(user.phone, text);
  if (sms.sent) return { channel: 'sms' };

  if (hasEmail) {
    const result = await EmailService.sendBookingNotice(user.email, emailPayload);
    if (result.success) {
      logger.info('SMS undeliverable — notification sent by email instead', {
        userId: user.id
      });
      return { channel: 'email_fallback' };
    }
  }

  logger.error('Notification could not be delivered on any channel', {
    userId: user.id,
    contactMethod,
    hasEmail
  });
  return { channel: 'none' };
};

export default { notifyClient };
