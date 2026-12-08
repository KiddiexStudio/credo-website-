const nodemailer = require('nodemailer');
const path = require('path');
const fs = require('fs');
const prisma = require('../config/prisma');

function isSmtpConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function createTransport() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

async function sendInvoiceEmail({ invoice, order, recipientEmail, recipientName, isResend = false }) {
  const subject = 'Your CREDO Order Invoice — Thank You for Shopping!';
  const log = await prisma.emailLog.create({
    data: {
      orderId: order.id,
      invoiceId: invoice.id,
      recipient: recipientEmail,
      subject,
      templateType: isResend ? 'INVOICE_RESEND' : 'INVOICE',
      status: 'QUEUED',
    },
  });

  if (!isSmtpConfigured()) {
    return prisma.emailLog.update({
      where: { id: log.id },
      data: {
        status: 'NOT_CONFIGURED',
        attempts: 1,
        errorMessage: 'SMTP provider is not configured (SMTP_HOST / SMTP_USER / SMTP_PASS missing in .env).',
      },
    });
  }

  try {
    const transporter = createTransport();
    const attachments = [];
    if (invoice.pdfPathA4) {
      const absPdf = path.join(__dirname, '..', invoice.pdfPathA4.replace(/^\//, ''));
      if (fs.existsSync(absPdf)) {
        attachments.push({
          filename: `${invoice.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
          path: absPdf,
        });
      }
    }

    const html = `
      <div style="background:#050505;color:#FFFFFF;font-family:Arial,sans-serif;padding:32px;max-width:600px;margin:0 auto;border:1px solid #2A2A2A;">
        <h1 style="letter-spacing:4px;color:#C0C0C0;margin-top:0;">CREDO</h1>
        <p style="color:#F5F5F5;">Hello ${recipientName || 'Customer'},</p>
        <p style="color:#A0A0A0;">Thank you for shopping with CREDO. Your invoice has been generated and is attached to this email as a PDF.</p>
        <div style="background:#151515;padding:16px;border:1px solid #2D2D2D;margin:20px 0;">
          <p style="margin:4px 0;"><strong>Order Number:</strong> ${order.orderNumber}</p>
          <p style="margin:4px 0;"><strong>Invoice Number:</strong> ${invoice.invoiceNumber}</p>
          <p style="margin:4px 0;"><strong>Payment Status:</strong> ${invoice.paymentStatusLabel}</p>
          <p style="margin:4px 0;"><strong>Total Amount:</strong> ${invoice.currency} ${Number(invoice.totalAmount).toFixed(2)}</p>
        </div>
        <p style="color:#A0A0A0;font-size:12px;">A printed copy of this invoice is also queued to be included inside your physical delivery parcel.</p>
      </div>
    `;

    const info = await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: recipientEmail,
      subject,
      html,
      attachments,
    });

    return prisma.emailLog.update({
      where: { id: log.id },
      data: {
        status: 'SENT',
        attempts: 1,
        messageId: info.messageId,
        sentAt: new Date(),
      },
    });
  } catch (err) {
    return prisma.emailLog.update({
      where: { id: log.id },
      data: {
        status: 'FAILED',
        attempts: 1,
        errorMessage: err.message,
      },
    });
  }
}

async function retryEmailLog(emailLogId) {
  const existing = await prisma.emailLog.findUnique({
    where: { id: emailLogId },
    include: {
      invoice: true,
      order: { include: { user: true } },
    },
  });
  if (!existing) {
    throw Object.assign(new Error('Email log not found'), { statusCode: 404 });
  }
  if (!isSmtpConfigured()) {
    return prisma.emailLog.update({
      where: { id: existing.id },
      data: {
        status: 'NOT_CONFIGURED',
        attempts: { increment: 1 },
        errorMessage: 'SMTP provider is not configured in .env.',
      },
    });
  }

  try {
    const transporter = createTransport();
    const attachments = [];
    if (existing.invoice?.pdfPathA4) {
      const absPdf = path.join(__dirname, '..', existing.invoice.pdfPathA4.replace(/^\//, ''));
      if (fs.existsSync(absPdf)) {
        attachments.push({
          filename: `${existing.invoice.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
          path: absPdf,
        });
      }
    }

    const info = await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: existing.recipient,
      subject: existing.subject,
      html: `<p>Your CREDO invoice (${existing.invoice?.invoiceNumber || ''}) for order ${existing.order?.orderNumber || ''} is attached.</p>`,
      attachments,
    });

    return prisma.emailLog.update({
      where: { id: existing.id },
      data: {
        status: 'SENT',
        attempts: { increment: 1 },
        messageId: info.messageId,
        errorMessage: null,
        sentAt: new Date(),
      },
    });
  } catch (err) {
    return prisma.emailLog.update({
      where: { id: existing.id },
      data: {
        status: 'FAILED',
        attempts: { increment: 1 },
        errorMessage: err.message,
      },
    });
  }
}

module.exports = {
  isSmtpConfigured,
  sendInvoiceEmail,
  retryEmailLog,
};
