const nodemailer = require('nodemailer');
const env = require('../config/env');
const { formatMinorCurrency } = require('../utils/currency');

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatReadableDate(dateValue) {
  const date = new Date(dateValue);
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

class EmailService {
  constructor({ transporter = null } = {}) {
    this.customTransporter = transporter;
    this.transporterPromise = null;
  }

  async getTransporter() {
    if (this.customTransporter) {
      return this.customTransporter;
    }

    if (!this.transporterPromise) {
      this.transporterPromise = this.createTransporter().catch((error) => {
        // Reset cached promise on creation failure so later attempts can retry.
        this.transporterPromise = null;
        throw error;
      });
    }

    return this.transporterPromise;
  }

  async createTransporter() {
    if (env.emailMode === 'smtp') {
      if (!env.smtpHost) {
        throw new Error('SMTP_HOST is required when EMAIL_MODE=smtp.');
      }
      return nodemailer.createTransport({
        host: env.smtpHost,
        port: env.smtpPort,
        secure: env.smtpSecure,
        auth: env.smtpUser
          ? {
              user: env.smtpUser,
              pass: env.smtpPass,
            }
          : undefined,
      });
    }

    if (env.emailMode === 'ethereal') {
      const testAccount = await nodemailer.createTestAccount();
      return nodemailer.createTransport({
        host: testAccount.smtp.host,
        port: testAccount.smtp.port,
        secure: testAccount.smtp.secure,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass,
        },
      });
    }

    // Default safe development/test transport: never sends email to real external mailboxes.
    return nodemailer.createTransport({
      jsonTransport: true,
    });
  }

  buildRentalConfirmationMessage({ user, order }) {
    const rentalDateText = formatReadableDate(order.orderDate);
    const dueDateText = formatReadableDate(order.dueDate);
    const totalFormatted = formatMinorCurrency(order.totalFeeMinor, order.currency);

    const itemLinesText = order.items
      .map(
        (item) =>
          `- ${item.title || item.titleSnapshot} (${item.format}) x ${item.quantity} — ${formatMinorCurrency(
            item.lineTotalMinor,
            order.currency
          )}`
      )
      .join('\n');

    const text = [
      `Hello ${user.name},`,
      '',
      'Thank you for renting with Booklane. Your rental order is confirmed.',
      '',
      `Order ID: ${order.orderNumber} (${order.id})`,
      `Rental Date: ${rentalDateText}`,
      `Due Date: ${dueDateText}`,
      '',
      'Rented Books:',
      itemLinesText,
      '',
      `Total Rental Fee: ${totalFormatted}`,
      '',
      'Please return physical copies on or before your due date.',
      'Booklane',
    ].join('\n');

    const itemRowsHtml = order.items
      .map(
        (item) => `
          <tr>
            <td style="padding:8px;border-bottom:1px solid #d8d0c0;">${escapeHtml(
              item.title || item.titleSnapshot
            )}</td>
            <td style="padding:8px;border-bottom:1px solid #d8d0c0;">${escapeHtml(item.format)}</td>
            <td style="padding:8px;border-bottom:1px solid #d8d0c0;text-align:center;">${item.quantity}</td>
            <td style="padding:8px;border-bottom:1px solid #d8d0c0;text-align:right;">${escapeHtml(
              formatMinorCurrency(item.lineTotalMinor, order.currency)
            )}</td>
          </tr>
        `
      )
      .join('');

    const html = `
      <div style="font-family:Arial,sans-serif;color:#111111;background:#f3eee3;padding:24px;">
        <div style="max-width:600px;margin:0 auto;background:#faf7f0;border:1px solid #d8d0c0;padding:24px;">
          <h1 style="font-family:Georgia,serif;margin:0 0 12px;color:#111111;">Booklane</h1>
          <p>Hello ${escapeHtml(user.name)},</p>
          <p>Your book rental order has been confirmed.</p>
          <p>
            <strong>Order ID:</strong> ${escapeHtml(order.orderNumber)} (${escapeHtml(order.id)})<br />
            <strong>Rental Date:</strong> ${escapeHtml(rentalDateText)}<br />
            <strong>Due Date:</strong> ${escapeHtml(dueDateText)}
          </p>
          <table style="width:100%;border-collapse:collapse;margin:16px 0;">
            <thead>
              <tr style="background:#111111;color:#f3eee3;">
                <th style="padding:8px;text-align:left;">Book Title</th>
                <th style="padding:8px;text-align:left;">Format</th>
                <th style="padding:8px;text-align:center;">Qty</th>
                <th style="padding:8px;text-align:right;">Fee</th>
              </tr>
            </thead>
            <tbody>
              ${itemRowsHtml}
            </tbody>
          </table>
          <p style="font-size:16px;font-weight:bold;text-align:right;color:#d9541e;">
            Total Rental Fee: ${escapeHtml(totalFormatted)}
          </p>
        </div>
      </div>
    `;

    return {
      from: env.emailFrom,
      to: user.email,
      subject: `Rental Confirmation — ${order.orderNumber} | Booklane`,
      text,
      html,
    };
  }

  async sendRentalConfirmation({ user, order }) {
    try {
      const transporter = await this.getTransporter();
      const message = this.buildRentalConfirmationMessage({ user, order });
      const info = await transporter.sendMail(message);
      const previewUrl =
        env.emailMode === 'ethereal' ? nodemailer.getTestMessageUrl(info) || null : null;

      if (env.nodeEnv === 'development' && env.emailMode === 'json') {
        console.info(
          `[EmailService:dev-json] Confirmation prepared for order ${order.orderNumber} (messageId=${info.messageId})`
        );
      }

      return {
        status: 'SENT',
        mode: env.emailMode,
        messageId: info.messageId || null,
        previewUrl,
        error: null,
      };
    } catch (error) {
      const safeError = String(error?.message || 'Email delivery failed.').slice(0, 280);
      if (!env.isTest) {
        console.error(
          `[EmailService] Failed to send confirmation for order ${order.orderNumber}:`,
          safeError
        );
      }
      return {
        status: 'FAILED',
        mode: env.emailMode,
        messageId: null,
        previewUrl: null,
        error: safeError,
      };
    }
  }
}

module.exports = new EmailService();
module.exports.EmailService = EmailService;
