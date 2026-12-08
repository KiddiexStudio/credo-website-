const express = require('express');
const prisma = require('../config/prisma');
const { requireAuth, requireRole } = require('../middleware/auth');
const { logAudit } = require('../utils/audit');

const router = express.Router();

// Public Trending Clothes endpoint
router.get('/', async (req, res, next) => {
  try {
    const { category, size, color, sort = 'rank' } = req.query;
    const now = new Date();

    const where = {
      isActive: true,
      isTrending: true,
      AND: [
        { OR: [{ trendingStartAt: null }, { trendingStartAt: { lte: now } }] },
        { OR: [{ trendingEndAt: null }, { trendingEndAt: { gte: now } }] },
      ],
    };

    if (category) {
      where.category = { slug: String(category) };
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

    const products = await prisma.product.findMany({
      where,
      include: {
        category: true,
        collections: true,
        images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
        variants: { where: { isActive: true }, include: { inventory: true } },
        trendingScore: true,
      },
    });

    const sorted = [...products].sort((a, b) => {
      if (sort === 'price_asc') return Number(a.basePrice) - Number(b.basePrice);
      if (sort === 'price_desc') return Number(b.basePrice) - Number(a.basePrice);
      if (sort === 'newest') return new Date(b.createdAt) - new Date(a.createdAt);

      // Default: pinned first, then manual rank, then genuine trending score
      if (a.isTrendingPinned !== b.isTrendingPinned) {
        return a.isTrendingPinned ? -1 : 1;
      }
      const rankA = a.trendingRank ?? 999999;
      const rankB = b.trendingRank ?? 999999;
      if (rankA !== rankB) return rankA - rankB;
      const scoreA = Number(a.trendingScore?.computedScore || 0);
      const scoreB = Number(b.trendingScore?.computedScore || 0);
      return scoreB - scoreA;
    });

    const campaigns = await prisma.trendingCampaign.findMany({
      where: {
        isActive: true,
        startsAt: { lte: now },
        endsAt: { gte: now },
      },
      orderBy: { startsAt: 'desc' },
    });

    const trendingCategories = await prisma.category.findMany({
      where: {
        isActive: true,
        products: { some: where },
      },
      orderBy: { sortOrder: 'asc' },
    });

    res.json({
      products: sorted,
      categories: trendingCategories,
      campaigns,
    });
  } catch (err) {
    next(err);
  }
});

// Admin: Manage trending status, pinning, ranking, scheduling
router.put('/admin/product/:id', requireAuth, requireRole('ADMIN', 'STAFF'), async (req, res, next) => {
  try {
    const {
      isTrending,
      isTrendingPinned,
      trendingRank,
      trendingStartAt,
      trendingEndAt,
      manualBoost,
    } = req.body;

    const updated = await prisma.product.update({
      where: { id: req.params.id },
      data: {
        isTrending: isTrending !== undefined ? Boolean(isTrending) : undefined,
        isTrendingPinned: isTrendingPinned !== undefined ? Boolean(isTrendingPinned) : undefined,
        trendingRank: trendingRank !== undefined ? (trendingRank === null || trendingRank === '' ? null : Number(trendingRank)) : undefined,
        trendingStartAt: trendingStartAt ? new Date(trendingStartAt) : trendingStartAt === null ? null : undefined,
        trendingEndAt: trendingEndAt ? new Date(trendingEndAt) : trendingEndAt === null ? null : undefined,
      },
      include: { trendingScore: true, category: true },
    });

    if (manualBoost !== undefined) {
      await prisma.trendingScore.upsert({
        where: { productId: updated.id },
        create: {
          productId: updated.id,
          manualBoost: Number(manualBoost),
          computedScore: Number(manualBoost),
        },
        update: {
          manualBoost: Number(manualBoost),
        },
      });
    }

    await logAudit({
      userId: req.user.id,
      action: 'TRENDING_UPDATED',
      entityType: 'Product',
      entityId: updated.id,
      details: req.body,
      req,
    });

    res.json({ product: updated });
  } catch (err) {
    next(err);
  }
});

// Admin: Recalculate trending scores strictly from real database activity
router.post('/admin/recalculate', requireAuth, requireRole('ADMIN', 'STAFF'), async (req, res, next) => {
  try {
    const products = await prisma.product.findMany({ select: { id: true } });
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    for (const p of products) {
      const grouped = await prisma.productActivity.groupBy({
        by: ['type'],
        where: { productId: p.id, createdAt: { gte: since } },
        _count: { _all: true },
      });

      const counts = { VIEW: 0, WISHLIST_ADD: 0, CART_ADD: 0, PURCHASE: 0 };
      for (const g of grouped) counts[g.type] = g._count._all;

      const existing = await prisma.trendingScore.findUnique({ where: { productId: p.id } });
      const manualBoost = Number(existing?.manualBoost || 0);
      const computedScore =
        counts.VIEW * 1 +
        counts.WISHLIST_ADD * 3 +
        counts.CART_ADD * 5 +
        counts.PURCHASE * 12 +
        manualBoost;

      await prisma.trendingScore.upsert({
        where: { productId: p.id },
        create: {
          productId: p.id,
          viewsCount: counts.VIEW,
          wishlistCount: counts.WISHLIST_ADD,
          cartAddCount: counts.CART_ADD,
          purchaseCount: counts.PURCHASE,
          manualBoost,
          computedScore,
        },
        update: {
          viewsCount: counts.VIEW,
          wishlistCount: counts.WISHLIST_ADD,
          cartAddCount: counts.CART_ADD,
          purchaseCount: counts.PURCHASE,
          computedScore,
        },
      });
    }

    res.json({ message: 'Trending scores recalculated from verified activity logs', count: products.length });
  } catch (err) {
    next(err);
  }
});

// Admin: Trending Campaigns
router.get('/admin/campaigns', requireAuth, requireRole('ADMIN', 'STAFF'), async (req, res, next) => {
  try {
    const campaigns = await prisma.trendingCampaign.findMany({ orderBy: { startsAt: 'desc' } });
    res.json({ campaigns });
  } catch (err) {
    next(err);
  }
});

router.post('/admin/campaigns', requireAuth, requireRole('ADMIN', 'STAFF'), async (req, res, next) => {
  try {
    const { title, subtitle, bannerUrl, startsAt, endsAt, productIds, isActive = true } = req.body;
    const campaign = await prisma.trendingCampaign.create({
      data: {
        title,
        subtitle,
        bannerUrl,
        startsAt: new Date(startsAt),
        endsAt: new Date(endsAt),
        productIds: productIds || [],
        isActive: Boolean(isActive),
      },
    });
    res.status(201).json({ campaign });
  } catch (err) {
    next(err);
  }
});

router.delete('/admin/campaigns/:id', requireAuth, requireRole('ADMIN', 'STAFF'), async (req, res, next) => {
  try {
    await prisma.trendingCampaign.delete({ where: { id: req.params.id } });
    res.json({ message: 'Campaign deleted' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
