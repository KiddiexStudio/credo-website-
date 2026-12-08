const express = require('express');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { requireAuth } = require('../middleware/auth');
const { calculateOrderTotals } = require('../services/pricingService');
const {
  createProviderPaymentOrder,
  verifyRazorpayPayment,
  handleRazorpayWebhook,
  handleStripeWebhook,
} = require('../payments/paymentService');
const { logAudit } = require('../utils/audit');

const router = express.Router();

const addressSchema = z.object({
  fullName: z.string().min(2),
  phone: z.string().min(6),
  line1: z.string().min(3),
  line2: z.string().optional().nullable(),
  city: z.string().min(2),
  state: z.string().min(2),
  stateCode: z.string().optional().nullable(),
  postalCode: z.string().min(3),
  country: z.string().default('India'),
  gstin: z.string().optional().nullable(),
});

function generateOrderNumber() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `ORD-${y}${m}${d}-${rand}`;
}

// Checkout & Order Creation
router.post('/orders/checkout', requireAuth, async (req, res, next) => {
  try {
    const schema = z.object({
      items: z
        .array(
          z.object({
            variantId: z.string().min(1),
            quantity: z.number().int().min(1).max(20),
          })
        )
        .min(1),
      shippingAddress: addressSchema,
      billingAddress: addressSchema.optional(),
      paymentMethod: z.enum(['RAZORPAY', 'STRIPE']),
      couponCode: z.string().optional().nullable(),
      customerGstNumber: z.string().optional().nullable(),
      notes: z.string().optional().nullable(),
      clearCart: z.boolean().default(true),
    });

    const data = schema.parse(req.body);
    const billingAddress = data.billingAddress || data.shippingAddress;

    const totals = await calculateOrderTotals({
      items: data.items,
      couponCode: data.couponCode,
      shippingAddress: data.shippingAddress,
      userId: req.user.id,
    });

    if (data.paymentMethod === 'COD') {
      return res.status(400).json({ error: 'Cash on Delivery is disabled. Only online payment is accepted.' });
    }

    const orderNumber = generateOrderNumber();

    // Transactional order creation + inventory reservation/deduction + coupon recording
    const order = await prisma.$transaction(async (tx) => {
      for (const line of totals.lines) {
        const inv = await tx.inventory.findUnique({ where: { variantId: line.variantId } });
        if (!inv || inv.quantityAvailable < line.quantity) {
          throw Object.assign(
            new Error(`Insufficient stock for ${line.productName} (${line.size} / ${line.color})`),
            { statusCode: 400 }
          );
        }
        await tx.inventory.update({
          where: { variantId: line.variantId },
          data: {
            quantityAvailable: { decrement: line.quantity },
          },
        });
      }

      const initialStatus = 'PENDING';
      const initialPayStatus = 'PENDING';

      const createdOrder = await tx.order.create({
        data: {
          orderNumber,
          userId: req.user.id,
          status: initialStatus,
          paymentMethod: data.paymentMethod,
          paymentStatus: initialPayStatus,
          currency: totals.currency,
          subtotal: totals.subtotal,
          productDiscount: totals.productDiscount,
          couponDiscount: totals.couponDiscount,
          couponId: totals.coupon?.id || null,
          couponCode: totals.coupon?.code || null,
          shippingCharge: totals.shippingCharge,
          taxableAmount: totals.taxableAmount,
          taxAmount: totals.taxAmount,
          totalAmount: totals.totalAmount,
          billingAddress,
          shippingAddress: data.shippingAddress,
          customerGstNumber: data.customerGstNumber || billingAddress.gstin || null,
          notes: data.notes || null,
          items: {
            create: totals.lines.map((l) => ({
              variantId: l.variantId,
              productName: l.productName,
              sku: l.sku,
              size: l.size,
              color: l.color,
              hsnCode: l.hsnCode,
              quantity: l.quantity,
              unitPrice: l.unitPrice,
              discountAmount: l.discountAmount,
              taxableAmount: l.taxableAmount,
              taxRate: l.taxRate,
              taxAmount: l.taxAmount,
              totalAmount: l.totalAmount,
            })),
          },
        },
        include: { items: true },
      });

      if (totals.coupon) {
        await tx.coupon.update({
          where: { id: totals.coupon.id },
          data: { usedCount: { increment: 1 } },
        });
        await tx.couponUsage.create({
          data: {
            couponId: totals.coupon.id,
            userId: req.user.id,
            orderId: createdOrder.id,
            discountAmount: totals.couponDiscount,
          },
        });
      }

      if (data.clearCart) {
        const cart = await tx.cart.findUnique({ where: { userId: req.user.id } });
        if (cart) {
          await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
        }
      }

      return createdOrder;
    });

    // Record genuine PURCHASE activity for trending engine
    for (const item of data.items) {
      const variant = await prisma.productVariant.findUnique({
        where: { id: item.variantId },
        select: { productId: true },
      });
      if (variant) {
        await prisma.productActivity.create({
          data: { productId: variant.productId, userId: req.user.id, type: 'PURCHASE' },
        });
        await prisma.trendingScore.upsert({
          where: { productId: variant.productId },
          create: { productId: variant.productId, purchaseCount: 1, computedScore: 12 },
          update: { purchaseCount: { increment: 1 }, computedScore: { increment: 12 } },
        });
      }
    }

    await logAudit({
      userId: req.user.id,
      action: 'ORDER_CREATED',
      entityType: 'Order',
      entityId: order.id,
      details: { orderNumber: order.orderNumber, paymentMethod: data.paymentMethod, total: Number(order.totalAmount) },
      req,
    });

    // Online payment order creation (Razorpay / Stripe) — invoice issued only after payment verification
    try {
      const { gatewayPayload } = await createProviderPaymentOrder({
        order,
        paymentMethod: data.paymentMethod,
      });
      return res.status(201).json({ order, invoice: null, gatewayPayload });
    } catch (gatewayErr) {
      // Gateway unavailable/misconfigured -> mark order payment failed and restore stock cleanly
      await prisma.$transaction(async (tx) => {
        for (const l of order.items) {
          await tx.inventory.update({
            where: { variantId: l.variantId },
            data: { quantityAvailable: { increment: l.quantity } },
          });
        }
        await tx.order.update({
          where: { id: order.id },
          data: { status: 'CANCELLED', paymentStatus: 'FAILED', cancellationReason: gatewayErr.message },
        });
      });
      throw gatewayErr;
    }
  } catch (err) {
    next(err);
  }
});

// Verify Razorpay Payment
router.post('/payments/razorpay/verify', requireAuth, async (req, res, next) => {
  try {
    const schema = z.object({
      orderId: z.string().min(1),
      razorpayOrderId: z.string().min(1),
      razorpayPaymentId: z.string().min(1),
      razorpaySignature: z.string().min(1),
    });
    const data = schema.parse(req.body);

    const ownOrder = await prisma.order.findFirst({
      where: { id: data.orderId, userId: req.user.id },
    });
    if (!ownOrder) {
      return res.status(404).json({ error: 'Order not found' });
    }

    const result = await verifyRazorpayPayment({ ...data, userId: req.user.id });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// Mark online payment failed from client checkout dismissal
router.post('/payments/:orderId/fail', requireAuth, async (req, res, next) => {
  try {
    const order = await prisma.order.findFirst({
      where: { id: req.params.orderId, userId: req.user.id },
      include: { items: true, invoice: true },
    });
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.paymentStatus === 'CAPTURED' || order.invoice) {
      return res.status(400).json({ error: 'Cannot fail an already captured/invoiced order' });
    }

    await prisma.$transaction(async (tx) => {
      for (const l of order.items) {
        await tx.inventory.update({
          where: { variantId: l.variantId },
          data: { quantityAvailable: { increment: l.quantity } },
        });
      }
      await tx.payment.updateMany({
        where: { orderId: order.id, status: 'PENDING' },
        data: { status: 'FAILED', failureReason: req.body.reason || 'Payment failed or cancelled by customer' },
      });
      await tx.order.update({
        where: { id: order.id },
        data: { paymentStatus: 'FAILED', status: 'CANCELLED', cancellationReason: 'Payment failed' },
      });
    });

    res.json({ message: 'Payment marked failed and inventory restored' });
  } catch (err) {
    next(err);
  }
});

// Razorpay & Stripe Webhooks (raw body handled in app.js)
router.post('/payments/razorpay/webhook', async (req, res, next) => {
  try {
    const sig = req.headers['x-razorpay-signature'];
    const result = await handleRazorpayWebhook({ rawBody: req.body, signature: sig });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/payments/stripe/webhook', async (req, res, next) => {
  try {
    const sig = req.headers['stripe-signature'];
    const result = await handleStripeWebhook({ rawBody: req.body, signature: sig });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// Customer Orders List & Detail
router.get('/orders/my', requireAuth, async (req, res, next) => {
  try {
    const orders = await prisma.order.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
      include: {
        items: true,
        invoice: { include: { creditNotes: true } },
        payments: true,
        fulfillmentJob: true,
        returnRequests: true,
      },
    });
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

router.get('/orders/my/:orderNumber', requireAuth, async (req, res, next) => {
  try {
    const order = await prisma.order.findFirst({
      where: { orderNumber: req.params.orderNumber, userId: req.user.id },
      include: {
        items: {
          include: {
            variant: {
              include: {
                product: { include: { images: { take: 1 } } },
              },
            },
          },
        },
        invoice: { include: { items: true, creditNotes: true } },
        payments: true,
        fulfillmentJob: true,
        returnRequests: { include: { creditNote: true } },
      },
    });
    if (!order) return res.status(404).json({ error: 'Order not found' });
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

// Customer Cancellation Request (only before shipment)
router.post('/orders/my/:id/cancel', requireAuth, async (req, res, next) => {
  try {
    const { reason } = z.object({ reason: z.string().min(3) }).parse(req.body);
    const order = await prisma.order.findFirst({
      where: { id: req.params.id, userId: req.user.id },
      include: { items: true, invoice: true },
    });
    if (!order) return res.status(404).json({ error: 'Order not found' });

    if (['SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED'].includes(order.status)) {
      return res.status(400).json({ error: `Cannot cancel order in status ${order.status}` });
    }

    // If invoice already issued, create a CANCELLATION request for admin credit note handling instead of silently wiping invoice
    if (order.invoice) {
      const reqRecord = await prisma.returnRequest.create({
        data: {
          orderId: order.id,
          userId: req.user.id,
          type: 'CANCELLATION',
          reason,
          itemsJson: order.items.map((i) => ({ productName: i.productName, sku: i.sku, quantity: i.quantity })),
          refundAmount: order.totalAmount,
          status: 'REQUESTED',
        },
      });
      return res.json({
        message: 'Invoice was already issued. Cancellation & credit note request submitted for admin processing.',
        returnRequest: reqRecord,
      });
    }

    await prisma.$transaction(async (tx) => {
      for (const l of order.items) {
        await tx.inventory.update({
          where: { variantId: l.variantId },
          data: { quantityAvailable: { increment: l.quantity } },
        });
      }
      await tx.order.update({
        where: { id: order.id },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
          cancellationReason: reason,
        },
      });
    });

    await logAudit({
      userId: req.user.id,
      action: 'ORDER_CANCELLED_BEFORE_INVOICE',
      entityType: 'Order',
      entityId: order.id,
      details: { reason },
      req,
    });

    res.json({ message: 'Order cancelled before invoice issuance' });
  } catch (err) {
    next(err);
  }
});

// Customer Return / Exchange Request
router.post('/orders/my/:id/return', requireAuth, async (req, res, next) => {
  try {
    const schema = z.object({
      type: z.enum(['RETURN', 'EXCHANGE']).default('RETURN'),
      reason: z.string().min(4),
      items: z.array(z.any()).optional(),
    });
    const data = schema.parse(req.body);

    const order = await prisma.order.findFirst({
      where: { id: req.params.id, userId: req.user.id },
      include: { items: true },
    });
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (!['DELIVERED', 'SHIPPED'].includes(order.status)) {
      return res.status(400).json({ error: 'Returns/exchanges can only be requested after shipment/delivery' });
    }

    const returnReq = await prisma.returnRequest.create({
      data: {
        orderId: order.id,
        userId: req.user.id,
        type: data.type,
        reason: data.reason,
        itemsJson: data.items?.length
          ? data.items
          : order.items.map((i) => ({ productName: i.productName, sku: i.sku, quantity: i.quantity, amount: Number(i.totalAmount) })),
        refundAmount: data.type === 'RETURN' ? order.totalAmount : null,
      },
    });

    res.status(201).json({ returnRequest: returnReq });
  } catch (err) {
    next(err);
  }
});

// Customer Coupon History
router.get('/coupons/my-history', requireAuth, async (req, res, next) => {
  try {
    const usages = await prisma.couponUsage.findMany({
      where: { userId: req.user.id },
      orderBy: { usedAt: 'desc' },
      include: {
        coupon: { select: { code: true, description: true, discountType: true, discountValue: true } },
        order: { select: { orderNumber: true, totalAmount: true, createdAt: true } },
      },
    });
    res.json({ usages });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
