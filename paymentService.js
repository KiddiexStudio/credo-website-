const crypto = require('crypto');
const Razorpay = require('razorpay');
const Stripe = require('stripe');
const prisma = require('../config/prisma');
const { issueInvoiceForOrder } = require('../services/invoiceWorkflowService');
const { getStoreSettings } = require('../services/storeSettingsService');
const { logAudit } = require('../utils/audit');

function getRazorpayClient() {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) return null;
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
}

function getStripeClient() {
  if (!process.env.STRIPE_SECRET_KEY) return null;
  return new Stripe(process.env.STRIPE_SECRET_KEY);
}

async function createProviderPaymentOrder({ order, paymentMethod }) {
  const amountPaise = Math.round(Number(order.totalAmount) * 100);

  if (paymentMethod === 'RAZORPAY') {
    const rzp = getRazorpayClient();
    if (!rzp) {
      throw Object.assign(
        new Error('Razorpay credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on the server.'),
        { statusCode: 503 }
      );
    }

    const rzpOrder = await rzp.orders.create({
      amount: amountPaise,
      currency: order.currency || 'INR',
      receipt: order.orderNumber,
      notes: { orderId: order.id, orderNumber: order.orderNumber },
    });

    const payment = await prisma.payment.create({
      data: {
        orderId: order.id,
        provider: 'RAZORPAY',
        providerOrderId: rzpOrder.id,
        amount: order.totalAmount,
        currency: order.currency,
        status: 'PENDING',
      },
    });

    return {
      payment,
      gatewayPayload: {
        provider: 'RAZORPAY',
        keyId: process.env.RAZORPAY_KEY_ID,
        orderId: rzpOrder.id,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
      },
    };
  }

  if (paymentMethod === 'STRIPE') {
    const stripe = getStripeClient();
    if (!stripe) {
      throw Object.assign(
        new Error('Stripe secret key (STRIPE_SECRET_KEY) is not configured on the server.'),
        { statusCode: 503 }
      );
    }

    const intent = await stripe.paymentIntents.create({
      amount: amountPaise,
      currency: (order.currency || 'INR').toLowerCase(),
      metadata: { orderId: order.id, orderNumber: order.orderNumber },
    });

    const payment = await prisma.payment.create({
      data: {
        orderId: order.id,
        provider: 'STRIPE',
        providerOrderId: intent.id,
        amount: order.totalAmount,
        currency: order.currency,
        status: 'PENDING',
      },
    });

    return {
      payment,
      gatewayPayload: {
        provider: 'STRIPE',
        clientSecret: intent.client_secret,
        paymentIntentId: intent.id,
      },
    };
  }

  throw Object.assign(new Error('Unsupported payment provider'), { statusCode: 400 });
}

async function verifyRazorpayPayment({
  orderId,
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
  userId,
}) {
  if (!process.env.RAZORPAY_KEY_SECRET) {
    throw Object.assign(new Error('Razorpay secret is not configured'), { statusCode: 503 });
  }

  // Duplicate payment protection
  const existingPaid = await prisma.payment.findUnique({
    where: { providerPaymentId: razorpayPaymentId },
  });
  if (existingPaid && existingPaid.status === 'CAPTURED') {
    const order = await prisma.order.findUnique({
      where: { id: existingPaid.orderId },
      include: { invoice: true },
    });
    return { order, duplicate: true };
  }

  const expected = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');

  const isValid =
    expected.length === String(razorpaySignature || '').length &&
    crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(String(razorpaySignature || '')));

  if (!isValid) {
    await prisma.payment.updateMany({
      where: { orderId, providerOrderId: razorpayOrderId },
      data: { status: 'FAILED', failureReason: 'Invalid Razorpay HMAC signature', signatureVerified: false },
    });
    throw Object.assign(new Error('Payment signature verification failed'), { statusCode: 400 });
  }

  const order = await prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findFirst({
      where: { orderId, providerOrderId: razorpayOrderId },
    });
    if (!payment) {
      throw Object.assign(new Error('Payment record not found'), { statusCode: 404 });
    }

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        providerPaymentId: razorpayPaymentId,
        status: 'CAPTURED',
        signatureVerified: true,
        paidAt: new Date(),
      },
    });

    return tx.order.update({
      where: { id: orderId },
      data: {
        paymentStatus: 'CAPTURED',
        status: 'CONFIRMED',
      },
    });
  });

  await logAudit({
    userId,
    action: 'PAYMENT_VERIFIED',
    entityType: 'Order',
    entityId: order.id,
    details: { provider: 'RAZORPAY', razorpayPaymentId },
  });

  const invoice = await issueInvoiceForOrder(order.id, { actorUserId: userId });
  return { order, invoice, duplicate: false };
}

async function handleRazorpayWebhook({ rawBody, signature }) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) {
    throw Object.assign(new Error('RAZORPAY_WEBHOOK_SECRET is not configured'), { statusCode: 503 });
  }

  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const valid =
    expected.length === String(signature || '').length &&
    crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(String(signature || '')));

  if (!valid) {
    throw Object.assign(new Error('Invalid webhook signature'), { statusCode: 400 });
  }

  const payload = JSON.parse(rawBody.toString('utf8'));
  const event = payload.event;
  const entity = payload.payload?.payment?.entity;
  if (!entity) return { ignored: true };

  const webhookEventId = `rzp:${event}:${entity.id}`;
  const alreadyProcessed = await prisma.payment.findUnique({
    where: { webhookEventId },
  });
  if (alreadyProcessed) {
    return { duplicate: true, event };
  }

  const payment = await prisma.payment.findFirst({
    where: { providerOrderId: entity.order_id },
  });
  if (!payment) return { ignored: true, reason: 'Payment record not found' };

  if (event === 'payment.captured') {
    await prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          providerPaymentId: entity.id,
          webhookEventId,
          status: 'CAPTURED',
          signatureVerified: true,
          methodDetail: entity.method || null,
          rawResponse: payload,
          paidAt: new Date(),
        },
      });
      await tx.order.update({
        where: { id: payment.orderId },
        data: { paymentStatus: 'CAPTURED', status: 'CONFIRMED' },
      });
    });

    await issueInvoiceForOrder(payment.orderId);
    return { processed: true, event };
  }

  if (event === 'payment.failed') {
    await prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          webhookEventId,
          status: 'FAILED',
          failureReason: entity.error_description || 'Payment failed',
          rawResponse: payload,
        },
      });
      await tx.order.update({
        where: { id: payment.orderId },
        data: { paymentStatus: 'FAILED' },
      });
    });
    return { processed: true, event };
  }

  return { ignored: true, event };
}

async function handleStripeWebhook({ rawBody, signature }) {
  const stripe = getStripeClient();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) {
    throw Object.assign(new Error('Stripe webhook is not configured'), { statusCode: 503 });
  }

  const event = stripe.webhooks.constructEvent(rawBody, signature, secret);
  const webhookEventId = `stripe:${event.id}`;
  const already = await prisma.payment.findUnique({ where: { webhookEventId } });
  if (already) return { duplicate: true, type: event.type };

  const obj = event.data?.object;
  if (event.type === 'payment_intent.succeeded' && obj) {
    const payment = await prisma.payment.findFirst({ where: { providerOrderId: obj.id } });
    if (!payment) return { ignored: true };

    await prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          providerPaymentId: obj.latest_charge || obj.id,
          webhookEventId,
          status: 'CAPTURED',
          signatureVerified: true,
          rawResponse: obj,
          paidAt: new Date(),
        },
      });
      await tx.order.update({
        where: { id: payment.orderId },
        data: { paymentStatus: 'CAPTURED', status: 'CONFIRMED' },
      });
    });

    await issueInvoiceForOrder(payment.orderId);
    return { processed: true, type: event.type };
  }

  if (event.type === 'payment_intent.payment_failed' && obj) {
    const payment = await prisma.payment.findFirst({ where: { providerOrderId: obj.id } });
    if (payment) {
      await prisma.$transaction(async (tx) => {
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            webhookEventId,
            status: 'FAILED',
            failureReason: obj.last_payment_error?.message || 'Stripe payment failed',
          },
        });
        await tx.order.update({
          where: { id: payment.orderId },
          data: { paymentStatus: 'FAILED' },
        });
      });
    }
    return { processed: true, type: event.type };
  }

  return { ignored: true, type: event.type };
}

async function confirmCodOrder(orderId, { actorUserId }) {
  const settings = await getStoreSettings();
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) throw Object.assign(new Error('Order not found'), { statusCode: 404 });
  if (order.paymentMethod !== 'COD') {
    throw Object.assign(new Error('Order is not Cash on Delivery'), { statusCode: 400 });
  }
  if (order.status === 'CANCELLED') {
    throw Object.assign(new Error('Cannot confirm cancelled order'), { statusCode: 400 });
  }

  const updated = await prisma.order.update({
    where: { id: orderId },
    data: { status: 'CONFIRMED' },
  });

  if (settings.codInvoiceTrigger === 'ON_CONFIRMATION') {
    await issueInvoiceForOrder(orderId, { actorUserId });
  }

  return updated;
}

module.exports = {
  createProviderPaymentOrder,
  verifyRazorpayPayment,
  handleRazorpayWebhook,
  handleStripeWebhook,
  confirmCodOrder,
};
