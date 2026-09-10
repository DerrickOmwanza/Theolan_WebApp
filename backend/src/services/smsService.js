import axios from 'axios';
import logger from '../middlewares/logger.js';
import { maskPhone } from '../utils/redact.js';

/**
 * SMS Notification Service
 * Sends SMS messages via Africa's Talking API.
 * Falls back to logging when API credentials are not configured.
 */

const API_KEY = process.env.AFRICASTALKING_API_KEY;
const USERNAME = process.env.AFRICASTALKING_USERNAME || 'sandbox';
const IS_SANDBOX = process.env.AFRICASTALKING_ENV !== 'production';

/**
 * The registered alphanumeric sender ID, e.g. "OLANALUM".
 *
 * 🔴 THIS IS THE SWITCH THAT FIXES SAFARICOM DELIVERY (audit #34).
 *
 * Africa's Talking only brands a message when the request names the sender. With
 * no `from`, they fall back to their shared default `AFRICASTKNG` — which
 * Safaricom refuses outright, silently, for roughly two thirds of the market.
 * Registering the sender ID with Africa's Talking is therefore NOT sufficient on
 * its own: this variable must also be set, or the app keeps using the shared
 * sender and nothing changes.
 *
 * Deliberately optional. While unset the payload omits `from` and behaves
 * exactly as before, so setting it is a one-line switch on the day approval
 * lands — no redeploy of code, no risk of breaking SMS in the meantime.
 */
const SENDER_ID = process.env.AFRICASTALKING_SENDER_ID;

const BASE_URL = IS_SANDBOX
  ? 'https://api.sandbox.africastalking.com'
  : 'https://api.africastalking.com';

// Africa's Talking per-recipient status codes that mean the message was
// accepted for delivery. Anything else is a rejection.
//   100 Processed · 101 Sent · 102 Queued
const ACCEPTED_STATUS_CODES = [100, 101, 102];

/**
 * Send an SMS message to a single recipient.
 *
 * @param {string} phone - Recipient phone in +254XXXXXXXXX format
 * @param {string} message - Message body (max 160 chars for single SMS)
 * @returns {Promise<{sent: boolean, messageId?: string, cost?: string}>}
 */
export const sendSMS = async (phone, message) => {
  // If the API key is not configured, nothing is sent. This MUST report
  // sent: false — it previously returned true, so every caller logged a happy
  // path for messages that never existed, and any email fallback never fired.
  if (!API_KEY || API_KEY === 'your_api_key') {
    // `message` carries the OTP for verification texts — never log the body.
    logger.warn("SMS NOT sent — Africa's Talking not configured", { phone: maskPhone(phone) });
    return { sent: false, reason: 'not_configured' };
  }

  logger.info('Attempting SMS send', { phone: maskPhone(phone), username: USERNAME, baseUrl: BASE_URL });

  try {
    const response = await axios.post(
      `${BASE_URL}/version1/messaging`,
      new URLSearchParams({
        username: USERNAME,
        to: phone,
        message: message,
        // Only included once a sender ID is registered and configured. Sending
        // an unregistered `from` is rejected by the networks, so it must stay
        // absent until approval.
        ...(SENDER_ID ? { from: SENDER_ID } : {})
      }).toString(),
      {
        headers: {
          apikey: API_KEY,
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json'
        },
        timeout: 10000 // 10s timeout
      }
    );

    const result = response.data;
    const smsData = result?.SMSMessageData;

    if (smsData?.Recipients?.length > 0) {
      const recipient = smsData.Recipients[0];
      const code = Number(recipient.statusCode);

      // Africa's Talking returns HTTP 200 with a PER-RECIPIENT status. Only
      // 100 (Processed), 101 (Sent) and 102 (Queued) mean accepted. Everything
      // else is a rejection — 402 InvalidSenderId, 403 InvalidPhoneNumber,
      // 405 InsufficientBalance, 406 UserInBlacklist, 407 CouldNotRoute, etc.
      //
      // This check was MISSING: any recipient entry was treated as success, so
      // rejected messages were logged as "sent successfully" and callers had no
      // idea. It is why Safaricom rejections looked like successes and never
      // triggered the email fallback.
      const accepted = ACCEPTED_STATUS_CODES.includes(code);

      if (accepted) {
        logger.info('SMS accepted by provider', {
          phone: maskPhone(phone),
          messageId: recipient.messageId,
          cost: recipient.cost,
          status: recipient.status,
          statusCode: code
        });
        return {
          sent: true,
          messageId: recipient.messageId,
          cost: recipient.cost
        };
      }

      logger.warn('SMS REJECTED by provider', {
        phone: maskPhone(phone),
        status: recipient.status,
        statusCode: code,
        hint:
          code === 402
            ? 'InvalidSenderId — the sender ID is not registered with this network (see audit log #34)'
            : undefined
      });
      return { sent: false, reason: recipient.status, statusCode: code };
    }

    logger.warn('SMS send returned no recipients', { phone: maskPhone(phone), response: result });
    return { sent: false };
  } catch (error) {
    logger.error('SMS send failed', {
      phone: maskPhone(phone),
      error: error.response?.data || error.message,
      status: error.response?.status,
      baseUrl: BASE_URL
    });
    return { sent: false, error: error.message };
  }
};

/**
 * Send a booking confirmation SMS.
 *
 * @param {Object} booking - Booking record
 * @param {string} booking.reference_number - e.g. "BKG001"
 * @param {Date|string} booking.scheduled_at - Scheduled date/time
 * @param {string} clientPhone - Client phone number
 * @param {string} [technicianName] - Assigned technician name (optional)
 */
export const buildBookingConfirmationText = (booking, technicianName) => {
  const date = new Date(booking.scheduled_at);
  const formattedDate = date.toLocaleDateString('en-KE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
  const formattedTime = date.toLocaleTimeString('en-KE', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

  let message = `The Olan Alum-int: Site visit confirmed for ${formattedDate} at ${formattedTime}.`;
  message += ` Ref: ${booking.reference_number}.`;
  if (technicianName) {
    message += ` Technician: ${technicianName}.`;
  }
  message += ' Reply CONFIRM or CANCEL. Call 0712916504 for support.';

  return message;
};

/**
 * Send a booking confirmation SMS.
 * Text is built separately so the same wording can be reused for email.
 */
export const sendBookingConfirmation = (booking, clientPhone, technicianName) =>
  sendSMS(clientPhone, buildBookingConfirmationText(booking, technicianName));

/**
 * Send a booking cancellation SMS.
 *
 * @param {string} referenceNumber - Booking reference (e.g. "BKG001")
 * @param {string} clientPhone - Client phone number
 * @param {string} [reason] - Cancellation reason (optional)
 */
export const buildBookingCancellationText = (referenceNumber, reason) => {
  let message = `The Olan Alum-int: Your booking ${referenceNumber} has been cancelled.`;
  if (reason) {
    message += ` Reason: ${reason}.`;
  }
  message += ' Book a new visit at theolanalumint.co.ke/booking';

  return message;
};

export const sendBookingCancellation = (referenceNumber, clientPhone, reason) =>
  sendSMS(clientPhone, buildBookingCancellationText(referenceNumber, reason));

/**
 * Send a booking reschedule SMS.
 *
 * @param {string} referenceNumber - Booking reference
 * @param {Date|string} newDateTime - New scheduled date/time
 * @param {string} clientPhone - Client phone number
 */
export const buildBookingRescheduleText = (referenceNumber, newDateTime) => {
  const date = new Date(newDateTime);
  const formattedDate = date.toLocaleDateString('en-KE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short'
  });
  const formattedTime = date.toLocaleTimeString('en-KE', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

  return `The Olan Alum-int: Your booking ${referenceNumber} has been rescheduled to ${formattedDate} at ${formattedTime}. Reply CONFIRM or call 0712916504.`;
};

export const sendBookingReschedule = (referenceNumber, newDateTime, clientPhone) =>
  sendSMS(clientPhone, buildBookingRescheduleText(referenceNumber, newDateTime));
