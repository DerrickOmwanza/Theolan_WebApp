import nodemailer from 'nodemailer';
import logger from '../middlewares/logger.js';
import { maskEmail } from '../utils/redact.js';

// ============================================================
// Email Service Configuration
// ============================================================

// Email goes through Brevo's SMTP relay (audit log #41). The port MUST be 2525:
// Render blocks outbound 25 / 465 / 587 on free web services, and 587 fails as a
// silent 120-second timeout with nothing useful in the logs (hard rule #1).
const EMAIL_HOST = process.env.SMTP_HOST || 'smtp-relay.brevo.com';
const EMAIL_PORT = parseInt(process.env.SMTP_PORT) || 2525;
const EMAIL_USER = process.env.SMTP_USER; // Brevo SMTP login, e.g. 8xxxxxx@smtp-brevo.com
const EMAIL_PASS = process.env.SMTP_PASS; // Brevo SMTP key — NOT the v3 API key
// FROM_EMAIL is set on the host. The brand domain theolanalumint.co.ke is
// authenticated in Brevo (DKIM + DMARC + branded `send.` subdomain, 11 Sep
// 2026), so any address on it sends aligned — in production this is
// `noreply@theolanalumint.co.ke`. The fallback is the Gmail sender that is
// verified regardless, so a fresh environment still sends.
const FROM_EMAIL = process.env.FROM_EMAIL || 'theolanalumint25@gmail.com';

// Display name shown in the recipient's inbox — "The Olan Alum-int Ltd" rather
// than a bare address.
const FROM_NAME = process.env.FROM_NAME || 'The Olan Alum-int Ltd';

// Where a customer who hits "reply" actually lands. These emails send from a
// noreply address, so Reply-To must point at a monitored inbox. Falls through
// to the contact-notification inbox, then the known-good Gmail — never the
// noreply address itself.
const REPLY_TO =
  process.env.REPLY_TO_EMAIL ||
  process.env.CONTACT_NOTIFY_EMAIL ||
  'theolanalumint25@gmail.com';

// Assembled once. nodemailer turns { name, address } into a correctly-encoded
// `From: "The Olan Alum-int Ltd" <noreply@theolanalumint.co.ke>` header.
const MAIL_FROM = { name: FROM_NAME, address: FROM_EMAIL };

// Public site base URL for links inside emails. Set FRONTEND_URL on the host;
// the fallback is the registered brand domain (theolanalumint.co.ke, HostAfrica
// 10 Sep 2026) and matches the invite links built in adminController.js.
// Trailing slash trimmed so `${SITE_URL}/x` never doubles up.
const SITE_URL = (process.env.FRONTEND_URL || 'https://theolanalumint.co.ke').replace(/\/+$/, '');

// Create transporter
const createTransporter = () => {
  if (!EMAIL_PASS) {
    logger.warn('Email service not configured - SMTP_PASS not set');
    return null;
  }

  return nodemailer.createTransport({
    host: EMAIL_HOST,
    port: EMAIL_PORT,
    secure: false, // true for 465, false for other ports
    auth: {
      user: EMAIL_USER,
      pass: EMAIL_PASS
    }
  });
};

// ============================================================
// Email Templates
// ============================================================

const templates = {
  quotation: (data) => ({
    subject: `Quotation #${data.reference_number} - The Olan Alum-int Ltd`,
    html: `
      <h2>Quotation Details</h2>
      <p><strong>Reference:</strong> ${data.reference_number}</p>
      <p><strong>Product:</strong> ${data.product_summary}</p>
      <p><strong>Total:</strong> KES ${data.total_price_kes?.toLocaleString()}</p>
      <p><strong>Quote Range:</strong> KES ${data.estimate_min_kes?.toLocaleString()} - ${data.estimate_max_kes?.toLocaleString()}</p>
      ${data.pdf_url ? `<p><a href="${data.pdf_url}">Download PDF</a></p>` : ''}
      <p>Thank you for choosing The Olan Alum-int Ltd.</p>
    `
  }),

  orderStatus: (data) => ({
    subject: `Order Update: ${data.status} - ${data.reference_number}`,
    html: `
      <h2>Order Status Update</h2>
      <p><strong>Order:</strong> ${data.reference_number}</p>
      <p><strong>Status:</strong> ${data.status}</p>
      <p><strong>Payment:</strong> ${data.payment_status}</p>
      ${data.notes ? `<p>${data.notes}</p>` : ''}
      <p><a href="${SITE_URL}/orders/${data.id}">Track your order</a></p>
    `
  }),

  otp: (data) => ({
    subject: `${data.code} is your verification code — The Olan Alum-int Ltd`,
    html: `
      <div style="font-family: Arial, Helvetica, sans-serif; max-width: 480px;">
        <h2 style="margin-bottom: 4px;">Verification code</h2>
        <p style="color: #555; margin-top: 0;">${data.purpose_text}</p>
        <p style="font-size: 32px; font-weight: bold; letter-spacing: 6px; margin: 24px 0;">
          ${data.code}
        </p>
        <p style="color: #555;">
          This code expires in ${data.expiry_minutes} minutes. If you didn't request it,
          you can safely ignore this email — nothing will change.
        </p>
        <p style="color: #888; font-size: 12px; margin-top: 32px;">
          The Olan Alum-int Ltd
        </p>
      </div>
    `
  }),

  // BL-27 — the label matches DOC_TITLES in pdf/documentTemplate.js.
  documentDelivery: (data) => {
    const label = { quotation: 'Quotation', invoice: 'Invoice', receipt: 'Receipt' }[data.type] || 'Document';
    return {
      subject: `${label} ${data.number} — The Olan Alum-int Ltd`,
      html: `
      <div style="font-family: Arial, Helvetica, sans-serif; max-width: 480px;">
        <h2 style="margin-bottom: 4px;">Your ${label.toLowerCase()} is attached</h2>
        <p style="color: #555;">Reference: <strong>${data.number}</strong></p>
        <p style="color: #555;">
          Total: <strong>KES ${Number(data.grand_total_kes).toLocaleString()}</strong>
        </p>
        <p style="color: #555; line-height: 1.6;">
          Please find your ${label.toLowerCase()} attached as a PDF. If you have any
          questions, reply to this email or call 0712916504.
        </p>
        <p style="color: #888; font-size: 12px; margin-top: 32px;">
          The Olan Alum-int Ltd
        </p>
      </div>
    `
    };
  },

  bookingNotice: (data) => ({
    subject: data.subject,
    html: `
      <div style="font-family: Arial, Helvetica, sans-serif; max-width: 520px;">
        <h2 style="margin-bottom: 8px;">${data.heading}</h2>
        <p style="color: #333; font-size: 15px; line-height: 1.6;">${data.body}</p>
        <p style="color: #888; font-size: 12px; margin-top: 28px;">
          The Olan Alum-int Ltd · Umoja 2, Embakasi West, Nairobi<br />
          Call 0712916504 for support
        </p>
      </div>
    `
  }),

  adminAlert: (data) => ({
    subject: `Admin Alert: ${data.title}`,
    html: `
      <h2>${data.title}</h2>
      <p>${data.message}</p>
      ${data.action_url ? `<p><a href="${data.action_url}">View Details</a></p>` : ''}
    `
  })
};

// ============================================================
// Email Service
// ============================================================

const EmailService = {
  /**
   * Send a one-time verification code.
   *
   * Used as a user-selectable alternative to SMS, because Africa's Talking
   * cannot currently deliver to Safaricom numbers (see audit log #34).
   *
   * Returns { success, error? } and never throws — callers treat a failed
   * send the same way they treat a failed SMS.
   */
  sendOTP: async (to, { code, purpose = 'verification', expiryMinutes = 10 }) => {
    const transporter = createTransporter();
    if (!transporter) {
      logger.warn('OTP email not sent - transporter not configured', { to: maskEmail(to), purpose });
      return { success: false, message: 'Email service not configured' };
    }

    const purposeText = {
      signup: 'Use this code to finish creating your account.',
      password_reset: 'Use this code to reset your password.',
      verification: 'Use this code to verify your account.'
    }[purpose] || 'Use this code to verify your account.';

    const { subject, html } = templates.otp({
      code,
      purpose_text: purposeText,
      expiry_minutes: expiryMinutes
    });

    try {
      const result = await transporter.sendMail({ from: MAIL_FROM, replyTo: REPLY_TO, to, subject, html });
      logger.info('OTP email sent', { to: maskEmail(to), purpose, messageId: result.messageId });
      return { success: true, messageId: result.messageId };
    } catch (error) {
      logger.error('Failed to send OTP email', { error: error.message, to: maskEmail(to), purpose });
      return { success: false, error: error.message };
    }
  },

  /**
   * Email a generated document (quotation / invoice / receipt) with its PDF
   * attached. This is the delivery mechanism itself, not a status
   * notification — it deliberately bypasses `notificationService.notifyClient`
   * (CLAUDE.md rule 12 is about SMS-first customer notices; a PDF cannot ride
   * along on SMS, so email is the only channel here). Never throws — the
   * caller treats a failed send the same way other channels do.
   *
   * @param {string} to
   * @param {Object} data - { type, number, grand_total_kes }
   * @param {Buffer} pdfBuffer
   * @param {string} pdfFilename
   */
  sendDocument: async (to, data, pdfBuffer, pdfFilename) => {
    const transporter = createTransporter();
    if (!transporter) {
      logger.warn('Document email not sent - transporter not configured', {
        to: maskEmail(to),
        number: data.number
      });
      return { success: false, message: 'Email service not configured' };
    }

    const { subject, html } = templates.documentDelivery(data);

    try {
      const result = await transporter.sendMail({
        from: MAIL_FROM,
        replyTo: REPLY_TO,
        to,
        subject,
        html,
        attachments: [
          { filename: pdfFilename, content: pdfBuffer, contentType: 'application/pdf' }
        ]
      });
      logger.info('Document email sent', {
        to: maskEmail(to),
        number: data.number,
        messageId: result.messageId
      });
      return { success: true, messageId: result.messageId };
    } catch (error) {
      logger.error('Failed to send document email', {
        error: error.message,
        to: maskEmail(to),
        number: data.number
      });
      return { success: false, error: error.message };
    }
  },

  /**
   * Send a booking notification (confirmation, cancellation, reschedule).
   *
   * The body text is the SAME wording as the SMS, built by smsService, so the
   * two channels can never drift apart.
   *
   * Returns { success } and never throws — callers treat a failed email the
   * same way they treat a failed SMS.
   */
  sendBookingNotice: async (to, { subject, heading, body }) => {
    const transporter = createTransporter();
    if (!transporter) {
      logger.warn('Booking email not sent - transporter not configured', { to: maskEmail(to) });
      return { success: false, message: 'Email service not configured' };
    }

    const tpl = templates.bookingNotice({ subject, heading, body });

    try {
      const result = await transporter.sendMail({
        from: MAIL_FROM,
        replyTo: REPLY_TO,
        to,
        subject: tpl.subject,
        html: tpl.html
      });
      logger.info('Booking email sent', { to: maskEmail(to), messageId: result.messageId });
      return { success: true, messageId: result.messageId };
    } catch (error) {
      logger.error('Failed to send booking email', { error: error.message, to: maskEmail(to) });
      return { success: false, error: error.message };
    }
  },

  /**
   * Send quotation email to client.
   */
  sendQuotation: async (to, data) => {
    const transporter = createTransporter();
    if (!transporter) {
      logger.warn('Email not sent - transporter not configured', { to: maskEmail(to), type: 'quotation' });
      return { success: false, message: 'Email service not configured' };
    }

    const { subject, html } = templates.quotation(data);

    try {
      const result = await transporter.sendMail({
        from: MAIL_FROM,
        replyTo: REPLY_TO,
        to,
        subject,
        html
      });

      logger.info('Quotation email sent', { to: maskEmail(to), messageId: result.messageId });
      return { success: true, messageId: result.messageId };
    } catch (error) {
      logger.error('Failed to send quotation email', { error: error.message, to: maskEmail(to) });
      return { success: false, error: error.message };
    }
  },

  /**
   * Send order status update email.
   */
  sendOrderUpdate: async (to, data) => {
    const transporter = createTransporter();
    if (!transporter) {
      logger.warn('Email not sent - transporter not configured', { to: maskEmail(to), type: 'order_update' });
      return { success: false, message: 'Email service not configured' };
    }

    const { subject, html } = templates.orderStatus(data);

    try {
      const result = await transporter.sendMail({
        from: MAIL_FROM,
        replyTo: REPLY_TO,
        to,
        subject,
        html
      });

      logger.info('Order update email sent', { to: maskEmail(to), orderId: data.id });
      return { success: true, messageId: result.messageId };
    } catch (error) {
      logger.error('Failed to send order update email', { error: error.message, to: maskEmail(to) });
      return { success: false, error: error.message };
    }
  },

  /**
   * Send admin alert email.
   */
  sendAdminAlert: async (to, data) => {
    const transporter = createTransporter();
    if (!transporter) {
      logger.warn('Email not sent - transporter not configured', { to: maskEmail(to), type: 'admin_alert' });
      return { success: false, message: 'Email service not configured' };
    }

    const { subject, html } = templates.adminAlert(data);

    try {
      const result = await transporter.sendMail({
        from: MAIL_FROM,
        replyTo: REPLY_TO,
        to,
        subject,
        html
      });

      logger.info('Admin alert email sent', { to: maskEmail(to) });
      return { success: true, messageId: result.messageId };
    } catch (error) {
      logger.error('Failed to send admin alert email', { error: error.message, to: maskEmail(to) });
      return { success: false, error: error.message };
    }
  }
};

export default EmailService;
