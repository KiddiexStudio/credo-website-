const express = require('express');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { optionalAuth } = require('../middleware/auth');
const { getStoreSettings } = require('../services/storeSettingsService');

const router = express.Router();

router.get('/storefront-config', async (req, res, next) => {
  try {
    const s = await getStoreSettings();
    res.json({
      brandName: s.brandName,
      announcementText: s.announcementText,
      currency: s.currency,
      defaultShippingFee: Number(s.defaultShippingFee),
      freeShippingThreshold: Number(s.freeShippingThreshold),
      codEnabled: false,
      razorpayEnabled: s.razorpayEnabled && Boolean(process.env.RAZORPAY_KEY_ID),
      stripeEnabled: s.stripeEnabled && Boolean(process.env.STRIPE_SECRET_KEY),
      instagramHandle: s.instagramHandle,
      instagramUrl: s.instagramUrl,
      email: s.email,
      phone: s.phone,
      website: s.website,
      returnPolicyText: s.returnPolicyText,
      gstConfigured: Boolean(s.isGstRegistered && s.gstin),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/categories', async (req, res, next) => {
  try {
    const categories = await prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        _count: { select: { products: { where: { isActive: true } } } },
      },
    });
    res.json({ categories });
  } catch (err) {
    next(err);
  }
});

router.get('/collections', async (req, res, next) => {
  try {
    const collections = await prisma.collection.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      include: {
        _count: { select: { products: { where: { isActive: true } } } },
      },
    });
    res.json({ collections });
  } catch (err) {
    next(err);
  }
});

router.get('/products', async (req, res, next) => {
  try {
    const {
      q,
      category,
      collection,
      highlight,
      size,
      color,
      newArrival,
      bestSeller,
      trending,
      minPrice,
      maxPrice,
      sort = 'newest',
      limit = '24',
      page = '1',
    } = req.query;

    const where = { isActive: true };

    if (q && String(q).trim()) {
      const term = String(q).trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { description: { contains: term, mode: 'insensitive' } },
        { skuPrefix: { contains: term, mode: 'insensitive' } },
      ];
    }

    if (category) {
      where.category = { slug: String(category) };
    }
    if (highlight) {
      where.category = { highlight: String(highlight).toUpperCase() };
    }
    if (collection) {
      where.collections = { some: { slug: String(collection) } };
    }
    if (newArrival === 'true') where.isNewArrival = true;
    if (bestSeller === 'true') where.isBestSeller = true;
    if (trending === 'true') where.isTrending = true;

    if (minPrice || maxPrice) {
      where.basePrice = {};
      if (minPrice) where.basePrice.gte = Number(minPrice);
      if (maxPrice) where.basePrice.lte = Number(maxPrice);
    }

    if (size || color) {
      where.variants = {
        some: {
          isActive: true,
          ...(size ? { size: String(size) } : {}),
          ...(color ? { color: { equals: String(color), mode: 'insensitive' } } : {}),
        },
      };
    }

    let orderBy = [{ createdAt: 'desc' }];
    if (sort === 'price_asc') orderBy = [{ basePrice: 'asc' }];
    else if (sort === 'price_desc') orderBy = [{ basePrice: 'desc' }];
    else if (sort === 'name_asc') orderBy = [{ name: 'asc' }];

    const take = Math.min(60, Math.max(1, Number(limit) || 24));
    const pageNum = Math.max(1, Number(page) || 1);
    const skip = (pageNum - 1) * take;

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        orderBy,
        skip,
        take,
        include: {
          category: true,
          collections: true,
          images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
          variants: {
            where: { isActive: true },
            include: { inventory: true },
          },
          reviews: { where: { isApproved: true }, select: { rating: true } },
        },
      }),
      prisma.product.count({ where }),
    ]);

    res.json({
      products,
      pagination: { total, page: pageNum, limit: take, pages: Math.ceil(total / take) },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/products/:slug', optionalAuth, async (req, res, next) => {
  try {
    const product = await prisma.product.findUnique({
      where: { slug: req.params.slug },
      include: {
        category: true,
        collections: true,
        images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
        variants: {
          where: { isActive: true },
          include: { inventory: true },
          orderBy: [{ size: 'asc' }, { color: 'asc' }],
        },
        reviews: {
          where: { isApproved: true },
          include: { user: { select: { fullName: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!product || !product.isActive) {
      return res.status(404).json({ error: 'Product not found' });
    }

    // Record genuine VIEW activity & increment trending score
    await prisma.productActivity.create({
      data: {
        productId: product.id,
        userId: req.user?.id || null,
        sessionId: req.headers['x-session-id'] || null,
        type: 'VIEW',
      },
    });

    await prisma.trendingScore.upsert({
      where: { productId: product.id },
      create: { productId: product.id, viewsCount: 1, computedScore: 1 },
      update: { viewsCount: { increment: 1 }, computedScore: { increment: 1 } },
    });

    const related = await prisma.product.findMany({
      where: {
        isActive: true,
        categoryId: product.categoryId,
        id: { not: product.id },
      },
      take: 4,
      include: {
        category: true,
        images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
        variants: { include: { inventory: true } },
      },
    });

    res.json({ product, related });
  } catch (err) {
    next(err);
  }
});

router.get('/banners', async (req, res, next) => {
  try {
    const { placement } = req.query;
    const banners = await prisma.banner.findMany({
      where: {
        isActive: true,
        ...(placement ? { placement: String(placement) } : {}),
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
    res.json({ banners });
  } catch (err) {
    next(err);
  }
});

router.get('/instagram', async (req, res, next) => {
  try {
    const posts = await prisma.socialMediaPost.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { postedAt: 'desc' }],
    });
    res.json({ posts });
  } catch (err) {
    next(err);
  }
});

router.get('/testimonials', async (req, res, next) => {
  try {
    const testimonials = await prisma.testimonial.findMany({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ testimonials });
  } catch (err) {
    next(err);
  }
});

router.post('/newsletter', async (req, res, next) => {
  try {
    const { email } = z.object({ email: z.string().email() }).parse(req.body);
    const sub = await prisma.newsletterSubscriber.upsert({
      where: { email: email.trim().toLowerCase() },
      create: { email: email.trim().toLowerCase(), isActive: true },
      update: { isActive: true },
    });
    res.status(201).json({ subscriber: sub, message: 'Subscribed to CREDO drops & updates' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
