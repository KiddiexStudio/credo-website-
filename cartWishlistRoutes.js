const express = require('express');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { optionalAuth, requireAuth } = require('../middleware/auth');
const { calculateOrderTotals } = require('../services/pricingService');

const router = express.Router();

async function resolveOrCreateCart(req) {
  if (req.user) {
    let cart = await prisma.cart.findUnique({ where: { userId: req.user.id } });
    if (!cart) {
      cart = await prisma.cart.create({ data: { userId: req.user.id } });
    }
    return cart;
  }
  const sessionId = req.headers['x-session-id'];
  if (!sessionId) return null;
  let cart = await prisma.cart.findUnique({ where: { sessionId: String(sessionId) } });
  if (!cart) {
    cart = await prisma.cart.create({ data: { sessionId: String(sessionId) } });
  }
  return cart;
}

async function fetchPopulatedCart(cartId) {
  if (!cartId) return { items: [], subtotal: 0 };
  const cart = await prisma.cart.findUnique({
    where: { id: cartId },
    include: {
      items: {
        orderBy: { createdAt: 'asc' },
        include: {
          variant: {
            include: {
              inventory: true,
              product: {
                include: {
                  images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }], take: 1 },
                  category: true,
                },
              },
            },
          },
        },
      },
    },
  });
  return cart || { items: [] };
}

router.get('/cart', optionalAuth, async (req, res, next) => {
  try {
    const cart = await resolveOrCreateCart(req);
    const full = await fetchPopulatedCart(cart?.id);
    res.json({ cart: full });
  } catch (err) {
    next(err);
  }
});

router.post('/cart/items', optionalAuth, async (req, res, next) => {
  try {
    const schema = z.object({
      variantId: z.string().min(1),
      quantity: z.number().int().min(1).max(20).default(1),
    });
    const { variantId, quantity } = schema.parse(req.body);

    const cart = await resolveOrCreateCart(req);
    if (!cart) {
      return res.status(400).json({ error: 'Missing session or authentication for cart' });
    }

    const variant = await prisma.productVariant.findUnique({
      where: { id: variantId },
      include: { inventory: true, product: true },
    });
    if (!variant || !variant.isActive || !variant.product.isActive) {
      return res.status(404).json({ error: 'Product variant not available' });
    }

    const existing = await prisma.cartItem.findUnique({
      where: { cartId_variantId: { cartId: cart.id, variantId } },
    });
    const newQty = (existing?.quantity || 0) + quantity;
    const available = variant.inventory?.quantityAvailable || 0;
    if (available < newQty) {
      return res.status(400).json({ error: `Only ${available} unit(s) available in stock` });
    }

    await prisma.cartItem.upsert({
      where: { cartId_variantId: { cartId: cart.id, variantId } },
      create: { cartId: cart.id, variantId, quantity },
      update: { quantity: newQty },
    });

    // Record genuine CART_ADD activity
    await prisma.productActivity.create({
      data: {
        productId: variant.productId,
        userId: req.user?.id || null,
        sessionId: req.headers['x-session-id'] || null,
        type: 'CART_ADD',
      },
    });
    await prisma.trendingScore.upsert({
      where: { productId: variant.productId },
      create: { productId: variant.productId, cartAddCount: 1, computedScore: 5 },
      update: { cartAddCount: { increment: 1 }, computedScore: { increment: 5 } },
    });

    const full = await fetchPopulatedCart(cart.id);
    res.json({ cart: full });
  } catch (err) {
    next(err);
  }
});

router.put('/cart/items/:itemId', optionalAuth, async (req, res, next) => {
  try {
    const { quantity } = z.object({ quantity: z.number().int().min(0).max(50) }).parse(req.body);
    const cart = await resolveOrCreateCart(req);
    if (!cart) return res.status(400).json({ error: 'Cart not found' });

    const item = await prisma.cartItem.findFirst({
      where: { id: req.params.itemId, cartId: cart.id },
      include: { variant: { include: { inventory: true } } },
    });
    if (!item) return res.status(404).json({ error: 'Cart item not found' });

    if (quantity === 0) {
      await prisma.cartItem.delete({ where: { id: item.id } });
    } else {
      const available = item.variant.inventory?.quantityAvailable || 0;
      if (available < quantity) {
        return res.status(400).json({ error: `Only ${available} unit(s) available in stock` });
      }
      await prisma.cartItem.update({
        where: { id: item.id },
        data: { quantity },
      });
    }

    const full = await fetchPopulatedCart(cart.id);
    res.json({ cart: full });
  } catch (err) {
    next(err);
  }
});

router.delete('/cart/items/:itemId', optionalAuth, async (req, res, next) => {
  try {
    const cart = await resolveOrCreateCart(req);
    if (!cart) return res.status(400).json({ error: 'Cart not found' });
    await prisma.cartItem.deleteMany({
      where: { id: req.params.itemId, cartId: cart.id },
    });
    const full = await fetchPopulatedCart(cart.id);
    res.json({ cart: full });
  } catch (err) {
    next(err);
  }
});

router.post('/cart/merge', requireAuth, async (req, res, next) => {
  try {
    const sessionId = req.body.sessionId || req.headers['x-session-id'];
    if (!sessionId) {
      const userCart = await resolveOrCreateCart(req);
      return res.json({ cart: await fetchPopulatedCart(userCart.id) });
    }

    const guestCart = await prisma.cart.findUnique({
      where: { sessionId: String(sessionId) },
      include: { items: true },
    });

    const userCart = await resolveOrCreateCart(req);
    if (guestCart && guestCart.items.length > 0) {
      for (const gItem of guestCart.items) {
        const existing = await prisma.cartItem.findUnique({
          where: { cartId_variantId: { cartId: userCart.id, variantId: gItem.variantId } },
        });
        await prisma.cartItem.upsert({
          where: { cartId_variantId: { cartId: userCart.id, variantId: gItem.variantId } },
          create: { cartId: userCart.id, variantId: gItem.variantId, quantity: gItem.quantity },
          update: { quantity: (existing?.quantity || 0) + gItem.quantity },
        });
      }
      await prisma.cart.delete({ where: { id: guestCart.id } });
    }

    res.json({ cart: await fetchPopulatedCart(userCart.id) });
  } catch (err) {
    next(err);
  }
});

router.post('/cart/preview-totals', optionalAuth, async (req, res, next) => {
  try {
    const { items, couponCode, shippingAddress } = req.body;
    const summary = await calculateOrderTotals({
      items,
      couponCode,
      shippingAddress: shippingAddress || { country: 'India' },
      userId: req.user?.id || null,
    });
    res.json({
      currency: summary.currency,
      subtotal: summary.subtotal,
      productDiscount: summary.productDiscount,
      couponDiscount: summary.couponDiscount,
      couponCode: summary.coupon?.code || null,
      shippingCharge: summary.shippingCharge,
      taxableAmount: summary.taxableAmount,
      cgstAmount: summary.cgstAmount,
      sgstAmount: summary.sgstAmount,
      igstAmount: summary.igstAmount,
      taxAmount: summary.taxAmount,
      totalAmount: summary.totalAmount,
      supplyType: summary.supplyType,
      placeOfSupply: summary.placeOfSupply,
    });
  } catch (err) {
    next(err);
  }
});

// WISHLIST
router.get('/wishlist', requireAuth, async (req, res, next) => {
  try {
    const wl = await prisma.wishlist.upsert({
      where: { userId: req.user.id },
      create: { userId: req.user.id },
      update: {},
      include: {
        items: {
          orderBy: { createdAt: 'desc' },
          include: {
            product: {
              include: {
                category: true,
                images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
                variants: { where: { isActive: true }, include: { inventory: true } },
              },
            },
          },
        },
      },
    });
    res.json({ wishlist: wl });
  } catch (err) {
    next(err);
  }
});

router.post('/wishlist/toggle', requireAuth, async (req, res, next) => {
  try {
    const { productId } = z.object({ productId: z.string().min(1) }).parse(req.body);
    const wl = await prisma.wishlist.upsert({
      where: { userId: req.user.id },
      create: { userId: req.user.id },
      update: {},
    });

    const existing = await prisma.wishlistItem.findUnique({
      where: { wishlistId_productId: { wishlistId: wl.id, productId } },
    });

    let added = false;
    if (existing) {
      await prisma.wishlistItem.delete({ where: { id: existing.id } });
    } else {
      await prisma.wishlistItem.create({
        data: { wishlistId: wl.id, productId },
      });
      added = true;
      await prisma.productActivity.create({
        data: { productId, userId: req.user.id, type: 'WISHLIST_ADD' },
      });
      await prisma.trendingScore.upsert({
        where: { productId },
        create: { productId, wishlistCount: 1, computedScore: 3 },
        update: { wishlistCount: { increment: 1 }, computedScore: { increment: 3 } },
      });
    }

    const updated = await prisma.wishlist.findUnique({
      where: { id: wl.id },
      include: {
        items: {
          include: {
            product: {
              include: {
                images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
                variants: { where: { isActive: true }, include: { inventory: true } },
              },
            },
          },
        },
      },
    });

    res.json({ added, wishlist: updated });
  } catch (err) {
    next(err);
  }
});

// CUSTOMER REVIEWS
router.post('/products/:productId/reviews', requireAuth, async (req, res, next) => {
  try {
    const schema = z.object({
      rating: z.number().int().min(1).max(5),
      title: z.string().optional(),
      comment: z.string().min(3),
    });
    const data = schema.parse(req.body);

    const hasPurchased = await prisma.orderItem.findFirst({
      where: {
        variant: { productId: req.params.productId },
        order: { userId: req.user.id, status: { notIn: ['CANCELLED'] } },
      },
    });

    const review = await prisma.review.create({
      data: {
        productId: req.params.productId,
        userId: req.user.id,
        rating: data.rating,
        title: data.title,
        comment: data.comment,
        isVerified: Boolean(hasPurchased),
      },
      include: { user: { select: { fullName: true } } },
    });

    res.status(201).json({ review });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
