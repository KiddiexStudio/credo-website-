const express = require('express');
const path = require('path');
const fs = require('fs');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { requireAuth, requireRole } = require('../middleware/auth');
const { createUploader } = require('../middleware/upload');
const { getStoreSettings } = require('../services/storeSettingsService');
const { issueInvoiceForOrder, issueCreditNoteForInvoice } = require('../services/invoiceWorkflowService');
const { confirmCodOrder } = require('../payments/paymentService');
const { sendInvoiceEmail, retryEmailLog } = require('../email/emailService');
const { dispatchToLocalPrinter, markPrintJobPrinted } = require('../printing/printService');
const { generatePackingSlipPDF } = require('../invoices/pdfGenerator');
const { logAudit } = require('../utils/audit');

const router = express.Router();

router.use(requireAuth, requireRole('ADMIN', 'STAFF'));

const uploadProductImg = createUploader('products');
const uploadBannerImg = createUploader('banners');
const uploadSocialImg = createUploader('social');

// ==========================================
// 1. ANALYTICS & DASHBOARD (REAL DB METRICS)
// ==========================================
router.get('/analytics', async (req, res, next) => {
  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      totalOrders,
      totalCustomers,
      totalProducts,
      lowStockCount,
      totalInvoices,
      invoicesToday,
      pendingPrintJobs,
      printedJobs,
      failedEmails,
      queuedEmails,
      creditNotesCount,
      pendingReturns,
      revenueAgg,
      recentOrders,
      ordersByStatus,
    ] = await Promise.all([
      prisma.order.count(),
      prisma.user.count({ where: { role: { name: 'CUSTOMER' } } }),
      prisma.product.count(),
      prisma.inventory.count({ where: { quantityAvailable: { lte: 5 } } }),
      prisma.invoice.count(),
      prisma.invoice.count({ where: { createdAt: { gte: startOfToday } } }),
      prisma.printJob.count({ where: { status: { in: ['QUEUED', 'PRINTER_UNAVAILABLE', 'FAILED'] } } }),
      prisma.printJob.count({ where: { status: 'PRINTED' } }),
      prisma.emailLog.count({ where: { status: 'FAILED' } }),
      prisma.emailLog.count({ where: { status: { in: ['QUEUED', 'NOT_CONFIGURED'] } } }),
      prisma.creditNote.count(),
      prisma.returnRequest.count({ where: { status: 'REQUESTED' } }),
      prisma.order.aggregate({
        where: { status: { notIn: ['CANCELLED', 'REFUNDED'] } },
        _sum: { totalAmount: true },
      }),
      prisma.order.findMany({
        take: 8,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { fullName: true, email: true } },
          invoice: { select: { invoiceNumber: true } },
        },
      }),
      prisma.order.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
    ]);

    res.json({
      metrics: {
        totalOrders,
        totalCustomers,
        totalProducts,
        lowStockCount,
        totalRevenue: Number(revenueAgg._sum.totalAmount || 0),
        totalInvoices,
        invoicesToday,
        pendingPrintJobs,
        printedJobs,
        failedEmails,
        queuedEmails,
        creditNotesCount,
        pendingReturns,
      },
      recentOrders,
      ordersByStatus,
    });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 2. FILE UPLOAD ENDPOINTS
// ==========================================
router.post('/upload/:type', (req, res, next) => {
  const { type } = req.params;
  const uploader =
    type === 'banners' ? uploadBannerImg : type === 'social' ? uploadSocialImg : uploadProductImg;

  uploader.single('image')(req, res, (err) => {
    if (err) return next(err);
    if (!req.file) return res.status(400).json({ error: 'No image file provided' });
    const folder = type === 'banners' ? 'banners' : type === 'social' ? 'social' : 'products';
    res.status(201).json({ url: `/uploads/${folder}/${req.file.filename}` });
  });
});

// ==========================================
// 3. CATEGORIES & COLLECTIONS CRUD
// ==========================================
router.get('/categories', async (req, res, next) => {
  try {
    const categories = await prisma.category.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { products: true } } },
    });
    res.json({ categories });
  } catch (err) {
    next(err);
  }
});

router.post('/categories', async (req, res, next) => {
  try {
    const { name, slug, highlight, description, imageUrl, sortOrder = 0, isActive = true } = req.body;
    const finalSlug = (slug || name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const cat = await prisma.category.create({
      data: {
        name,
        slug: finalSlug,
        highlight: highlight ? highlight.toUpperCase() : null,
        description,
        imageUrl,
        sortOrder: Number(sortOrder) || 0,
        isActive: Boolean(isActive),
      },
    });
    res.status(201).json({ category: cat });
  } catch (err) {
    next(err);
  }
});

router.put('/categories/:id', async (req, res, next) => {
  try {
    const { name, slug, highlight, description, imageUrl, sortOrder, isActive } = req.body;
    const cat = await prisma.category.update({
      where: { id: req.params.id },
      data: {
        name,
        slug,
        highlight: highlight !== undefined ? (highlight ? highlight.toUpperCase() : null) : undefined,
        description,
        imageUrl,
        sortOrder: sortOrder !== undefined ? Number(sortOrder) : undefined,
        isActive: isActive !== undefined ? Boolean(isActive) : undefined,
      },
    });
    res.json({ category: cat });
  } catch (err) {
    next(err);
  }
});

router.delete('/categories/:id', async (req, res, next) => {
  try {
    await prisma.category.delete({ where: { id: req.params.id } });
    res.json({ message: 'Category deleted' });
  } catch (err) {
    next(err);
  }
});

router.get('/collections', async (req, res, next) => {
  try {
    const collections = await prisma.collection.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      include: { _count: { select: { products: true } } },
    });
    res.json({ collections });
  } catch (err) {
    next(err);
  }
});

router.post('/collections', async (req, res, next) => {
  try {
    const { name, slug, subtitle, description, bannerUrl, isFeatured = false, sortOrder = 0, isActive = true } = req.body;
    const finalSlug = (slug || name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const col = await prisma.collection.create({
      data: {
        name,
        slug: finalSlug,
        subtitle,
        description,
        bannerUrl,
        isFeatured: Boolean(isFeatured),
        sortOrder: Number(sortOrder) || 0,
        isActive: Boolean(isActive),
      },
    });
    res.status(201).json({ collection: col });
  } catch (err) {
    next(err);
  }
});

router.put('/collections/:id', async (req, res, next) => {
  try {
    const { name, slug, subtitle, description, bannerUrl, isFeatured, sortOrder, isActive } = req.body;
    const col = await prisma.collection.update({
      where: { id: req.params.id },
      data: {
        name,
        slug,
        subtitle,
        description,
        bannerUrl,
        isFeatured: isFeatured !== undefined ? Boolean(isFeatured) : undefined,
        sortOrder: sortOrder !== undefined ? Number(sortOrder) : undefined,
        isActive: isActive !== undefined ? Boolean(isActive) : undefined,
      },
    });
    res.json({ collection: col });
  } catch (err) {
    next(err);
  }
});

router.delete('/collections/:id', async (req, res, next) => {
  try {
    await prisma.collection.delete({ where: { id: req.params.id } });
    res.json({ message: 'Collection deleted' });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 4. PRODUCTS, VARIANTS & INVENTORY
// ==========================================
router.get('/products', async (req, res, next) => {
  try {
    const products = await prisma.product.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        category: true,
        collections: true,
        images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
        variants: { include: { inventory: true } },
        trendingScore: true,
      },
    });
    res.json({ products });
  } catch (err) {
    next(err);
  }
});

router.post('/products', async (req, res, next) => {
  try {
    const b = req.body;
    const slug = (b.slug || b.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const product = await prisma.product.create({
      data: {
        name: b.name,
        slug,
        skuPrefix: b.skuPrefix.toUpperCase(),
        shortDescription: b.shortDescription || null,
        description: b.description || '',
        fabricDetails: b.fabricDetails || null,
        careInstructions: b.careInstructions || null,
        sizeGuideJson: b.sizeGuideJson || null,
        hsnCode: b.hsnCode || '6203',
        taxRate: b.taxRate !== undefined && b.taxRate !== '' && b.taxRate !== null ? Number(b.taxRate) : null,
        basePrice: Number(b.basePrice),
        compareAtPrice: b.compareAtPrice ? Number(b.compareAtPrice) : null,
        discountPercent: b.discountPercent ? Number(b.discountPercent) : null,
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : true,
        isNewArrival: Boolean(b.isNewArrival),
        isBestSeller: Boolean(b.isBestSeller),
        isTrending: Boolean(b.isTrending),
        isTrendingPinned: Boolean(b.isTrendingPinned),
        trendingRank: b.trendingRank ? Number(b.trendingRank) : null,
        categoryId: b.categoryId,
        collections: b.collectionIds?.length
          ? { connect: b.collectionIds.map((id) => ({ id })) }
          : undefined,
        images: b.images?.length
          ? {
              create: b.images.map((img, idx) => ({
                url: img.url,
                altText: img.altText || b.name,
                isPrimary: img.isPrimary ?? idx === 0,
                sortOrder: idx,
              })),
            }
          : undefined,
        variants: b.variants?.length
          ? {
              create: b.variants.map((v) => ({
                sku: v.sku || `${b.skuPrefix.toUpperCase()}-${v.size}-${v.color}`.replace(/\s+/g, '').toUpperCase(),
                size: v.size,
                color: v.color,
                colorHex: v.colorHex || null,
                price: v.price ? Number(v.price) : null,
                inventory: {
                  create: {
                    quantityAvailable: Number(v.stock || 0),
                    lowStockThreshold: Number(v.lowStockThreshold || 5),
                  },
                },
              })),
            }
          : undefined,
      },
      include: {
        category: true,
        collections: true,
        images: true,
        variants: { include: { inventory: true } },
      },
    });

    await logAudit({
      userId: req.user.id,
      action: 'PRODUCT_CREATED',
      entityType: 'Product',
      entityId: product.id,
      details: { name: product.name, skuPrefix: product.skuPrefix },
      req,
    });

    res.status(201).json({ product });
  } catch (err) {
    next(err);
  }
});

router.put('/products/:id', async (req, res, next) => {
  try {
    const b = req.body;
    const product = await prisma.product.update({
      where: { id: req.params.id },
      data: {
        name: b.name,
        shortDescription: b.shortDescription,
        description: b.description,
        fabricDetails: b.fabricDetails,
        careInstructions: b.careInstructions,
        sizeGuideJson: b.sizeGuideJson,
        hsnCode: b.hsnCode,
        taxRate: b.taxRate !== undefined && b.taxRate !== '' && b.taxRate !== null ? Number(b.taxRate) : null,
        basePrice: b.basePrice !== undefined ? Number(b.basePrice) : undefined,
        compareAtPrice: b.compareAtPrice !== undefined ? (b.compareAtPrice ? Number(b.compareAtPrice) : null) : undefined,
        discountPercent: b.discountPercent !== undefined ? (b.discountPercent ? Number(b.discountPercent) : null) : undefined,
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : undefined,
        isNewArrival: b.isNewArrival !== undefined ? Boolean(b.isNewArrival) : undefined,
        isBestSeller: b.isBestSeller !== undefined ? Boolean(b.isBestSeller) : undefined,
        isTrending: b.isTrending !== undefined ? Boolean(b.isTrending) : undefined,
        categoryId: b.categoryId,
        ...(b.collectionIds
          ? { collections: { set: b.collectionIds.map((id) => ({ id })) } }
          : {}),
      },
      include: {
        category: true,
        collections: true,
        images: true,
        variants: { include: { inventory: true } },
      },
    });

    if (Array.isArray(b.images)) {
      await prisma.productImage.deleteMany({ where: { productId: product.id } });
      if (b.images.length) {
        await prisma.productImage.createMany({
          data: b.images.map((img, idx) => ({
            productId: product.id,
            url: img.url,
            altText: img.altText || product.name,
            isPrimary: img.isPrimary ?? idx === 0,
            sortOrder: idx,
          })),
        });
      }
    }

    const refreshed = await prisma.product.findUnique({
      where: { id: product.id },
      include: {
        category: true,
        collections: true,
        images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
        variants: { include: { inventory: true } },
      },
    });

    res.json({ product: refreshed });
  } catch (err) {
    next(err);
  }
});

router.post('/products/:id/variants', async (req, res, next) => {
  try {
    const { sku, size, color, colorHex, price, stock = 0 } = req.body;
    const product = await prisma.product.findUnique({ where: { id: req.params.id } });
    if (!product) return res.status(404).json({ error: 'Product not found' });

    const finalSku = (sku || `${product.skuPrefix}-${size}-${color}`).replace(/\s+/g, '').toUpperCase();
    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        sku: finalSku,
        size,
        color,
        colorHex: colorHex || null,
        price: price ? Number(price) : null,
        inventory: {
          create: { quantityAvailable: Number(stock) || 0 },
        },
      },
      include: { inventory: true },
    });

    res.status(201).json({ variant });
  } catch (err) {
    next(err);
  }
});

router.put('/inventory/:variantId', async (req, res, next) => {
  try {
    const { quantityAvailable, lowStockThreshold, warehouseLocation } = req.body;
    const inv = await prisma.inventory.upsert({
      where: { variantId: req.params.variantId },
      create: {
        variantId: req.params.variantId,
        quantityAvailable: Number(quantityAvailable || 0),
        lowStockThreshold: Number(lowStockThreshold || 5),
        warehouseLocation: warehouseLocation || null,
      },
      update: {
        quantityAvailable: quantityAvailable !== undefined ? Number(quantityAvailable) : undefined,
        lowStockThreshold: lowStockThreshold !== undefined ? Number(lowStockThreshold) : undefined,
        warehouseLocation: warehouseLocation !== undefined ? warehouseLocation : undefined,
      },
    });
    res.json({ inventory: inv });
  } catch (err) {
    next(err);
  }
});

router.get('/inventory', async (req, res, next) => {
  try {
    const variants = await prisma.productVariant.findMany({
      include: {
        product: { select: { id: true, name: true, skuPrefix: true, isActive: true } },
        inventory: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ variants });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 5. ORDERS MANAGEMENT
// ==========================================
router.get('/orders', async (req, res, next) => {
  try {
    const { status, q } = req.query;
    const where = {};
    if (status) where.status = String(status);
    if (q) {
      where.OR = [
        { orderNumber: { contains: String(q), mode: 'insensitive' } },
        { user: { fullName: { contains: String(q), mode: 'insensitive' } } },
        { user: { email: { contains: String(q), mode: 'insensitive' } } },
      ];
    }

    const orders = await prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true } },
        items: true,
        payments: true,
        invoice: { include: { creditNotes: true, printJobs: true, emailLogs: true } },
        fulfillmentJob: true,
        packingSlip: true,
      },
    });
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

router.post('/orders/:id/confirm-cod', async (req, res, next) => {
  try {
    const order = await confirmCodOrder(req.params.id, { actorUserId: req.user.id });
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

router.put('/orders/:id/status', async (req, res, next) => {
  try {
    const { status, trackingNumber, courierName, paymentStatus } = req.body;
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: { fulfillmentJob: true, invoice: true },
    });
    if (!order) return res.status(404).json({ error: 'Order not found' });

    const settings = await getStoreSettings();

    // Enforce mandatory physical invoice inclusion in parcel before shipping if configured
    if (status === 'SHIPPED' && settings.mandatoryInvoiceInParcel) {
      const job = order.fulfillmentJob;
      if (!order.invoice || !job || !job.checklistInvoicePrinted || !job.checklistInvoiceInserted) {
        return res.status(400).json({
          error:
            'Mandatory fulfillment checkpoint: Invoice must be generated, printed, and confirmed inserted into parcel before marking SHIPPED.',
        });
      }
    }

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        status: status || order.status,
        paymentStatus: paymentStatus || order.paymentStatus,
        trackingNumber: trackingNumber !== undefined ? trackingNumber : order.trackingNumber,
        courierName: courierName !== undefined ? courierName : order.courierName,
        shippedAt: status === 'SHIPPED' && !order.shippedAt ? new Date() : order.shippedAt,
        deliveredAt: status === 'DELIVERED' && !order.deliveredAt ? new Date() : order.deliveredAt,
      },
      include: { invoice: true, fulfillmentJob: true },
    });

    if (status === 'SHIPPED' && order.fulfillmentJob) {
      await prisma.fulfillmentJob.update({
        where: { id: order.fulfillmentJob.id },
        data: { status: 'SHIPPED' },
      });
    }
    if (status === 'DELIVERED') {
      if (order.fulfillmentJob) {
        await prisma.fulfillmentJob.update({
          where: { id: order.fulfillmentJob.id },
          data: { status: 'DELIVERED' },
        });
      }
      // If COD invoice was configured ON_DELIVERY, trigger invoice issuance now
      if (order.paymentMethod === 'COD' && !order.invoice && settings.codInvoiceTrigger === 'ON_DELIVERY') {
        await issueInvoiceForOrder(order.id, { actorUserId: req.user.id });
      }
    }

    await logAudit({
      userId: req.user.id,
      action: 'ORDER_STATUS_UPDATED',
      entityType: 'Order',
      entityId: order.id,
      details: { status, trackingNumber, courierName },
      req,
    });

    res.json({ order: updated });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 6. INVOICES, EMAILS & CREDIT NOTES
// ==========================================
router.get('/invoices', async (req, res, next) => {
  try {
    const { q, from, to, printStatus, emailStatus } = req.query;
    const where = {};

    if (q && String(q).trim()) {
      const term = String(q).trim();
      where.OR = [
        { invoiceNumber: { contains: term, mode: 'insensitive' } },
        { order: { orderNumber: { contains: term, mode: 'insensitive' } } },
        { order: { user: { fullName: { contains: term, mode: 'insensitive' } } } },
        { order: { user: { email: { contains: term, mode: 'insensitive' } } } },
      ];
    }

    if (from || to) {
      where.invoiceDate = {};
      if (from) where.invoiceDate.gte = new Date(from);
      if (to) where.invoiceDate.lte = new Date(to);
    }

    if (printStatus) {
      where.printJobs = { some: { status: String(printStatus) } };
    }
    if (emailStatus) {
      where.emailLogs = { some: { status: String(emailStatus) } };
    }

    const [invoices, creditNotes, cancelledOrdersReview] = await Promise.all([
      prisma.invoice.findMany({
        where,
        orderBy: { invoiceDate: 'desc' },
        include: {
          order: {
            include: {
              user: { select: { id: true, fullName: true, email: true, phone: true } },
            },
          },
          items: true,
          creditNotes: true,
          printJobs: { orderBy: { createdAt: 'desc' } },
          emailLogs: { orderBy: { createdAt: 'desc' } },
          fulfillmentJobs: true,
        },
      }),
      prisma.creditNote.findMany({
        orderBy: { issuedAt: 'desc' },
        include: {
          invoice: {
            select: {
              invoiceNumber: true,
              order: { select: { orderNumber: true, user: { select: { fullName: true, email: true } } } },
            },
          },
        },
      }),
      prisma.order.findMany({
        where: { status: 'CANCELLED', invoice: { isNot: null } },
        include: { invoice: true, user: { select: { fullName: true, email: true } } },
      }),
    ]);

    res.json({ invoices, creditNotes, cancelledOrdersReview });
  } catch (err) {
    next(err);
  }
});

router.post('/invoices/issue/:orderId', async (req, res, next) => {
  try {
    const invoice = await issueInvoiceForOrder(req.params.orderId, { actorUserId: req.user.id });
    res.status(201).json({ invoice });
  } catch (err) {
    next(err);
  }
});

router.post('/invoices/:id/resend-email', async (req, res, next) => {
  try {
    const invoice = await prisma.invoice.findUnique({
      where: { id: req.params.id },
      include: { order: { include: { user: true } } },
    });
    if (!invoice) return res.status(404).json({ error: 'Invoice not found' });

    const log = await sendInvoiceEmail({
      invoice,
      order: invoice.order,
      recipientEmail: invoice.order.user.email,
      recipientName: invoice.order.user.fullName,
      isResend: true,
    });

    res.json({ emailLog: log });
  } catch (err) {
    next(err);
  }
});

router.post('/email-logs/:id/retry', async (req, res, next) => {
  try {
    const log = await retryEmailLog(req.params.id);
    res.json({ emailLog: log });
  } catch (err) {
    next(err);
  }
});

router.post('/invoices/:id/credit-note', requireRole('ADMIN'), async (req, res, next) => {
  try {
    const schema = z.object({
      reason: z.string().min(3),
      refundAmount: z.number().positive(),
      items: z.array(z.any()).optional(),
    });
    const data = schema.parse({
      ...req.body,
      refundAmount: Number(req.body.refundAmount),
    });

    const creditNote = await issueCreditNoteForInvoice({
      invoiceId: req.params.id,
      reason: data.reason,
      refundAmount: data.refundAmount,
      items: data.items || [],
      actorUserId: req.user.id,
    });

    res.status(201).json({ creditNote });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 7. INVOICE PRINTING & PACKAGING FULFILLMENT
// ==========================================
router.get('/fulfillment', async (req, res, next) => {
  try {
    const jobs = await prisma.fulfillmentJob.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        order: {
          include: {
            user: { select: { fullName: true, email: true, phone: true } },
            items: true,
          },
        },
        invoice: {
          include: {
            printJobs: { orderBy: { createdAt: 'desc' } },
          },
        },
        packingSlip: true,
      },
    });

    const settings = await getStoreSettings();
    res.json({ jobs, mandatoryInvoiceInParcel: settings.mandatoryInvoiceInParcel });
  } catch (err) {
    next(err);
  }
});

router.put('/fulfillment/:id/checklist', async (req, res, next) => {
  try {
    const job = await prisma.fulfillmentJob.findUnique({
      where: { id: req.params.id },
      include: { invoice: true },
    });
    if (!job) return res.status(404).json({ error: 'Fulfillment job not found' });

    const b = req.body;
    const settings = await getStoreSettings();

    // Prevent marking inserted if not printed yet
    const nextPrinted =
      b.checklistInvoicePrinted !== undefined ? Boolean(b.checklistInvoicePrinted) : job.checklistInvoicePrinted;
    const nextInserted =
      b.checklistInvoiceInserted !== undefined ? Boolean(b.checklistInvoiceInserted) : job.checklistInvoiceInserted;

    if (nextInserted && !nextPrinted) {
      return res.status(400).json({ error: 'Confirm invoice is physically printed before marking inserted in parcel.' });
    }

    const nextPicked = b.checklistProductsPicked ?? job.checklistProductsPicked;
    const nextSizes = b.checklistSizesVerified ?? job.checklistSizesVerified;
    const nextQty = b.checklistQuantitiesVerified ?? job.checklistQuantitiesVerified;
    const nextSealed = b.checklistPackageSealed ?? job.checklistPackageSealed;
    const nextLabel = b.checklistShippingLabel ?? job.checklistShippingLabel;

    let nextStatus = job.status;
    const allChecked =
      nextPicked &&
      nextSizes &&
      nextQty &&
      job.checklistInvoiceGenerated &&
      (!settings.mandatoryInvoiceInParcel || (nextPrinted && nextInserted)) &&
      nextSealed &&
      nextLabel;

    if (allChecked) nextStatus = 'READY_TO_SHIP';
    else if (nextSealed) nextStatus = 'PACKED';
    else if (nextPrinted) nextStatus = 'PRINTED';
    else if (nextPicked) nextStatus = 'PICKING';

    const staffName = req.user.fullName;

    const updated = await prisma.$transaction(async (tx) => {
      const f = await tx.fulfillmentJob.update({
        where: { id: job.id },
        data: {
          checklistProductsPicked: nextPicked,
          checklistSizesVerified: nextSizes,
          checklistQuantitiesVerified: nextQty,
          checklistInvoicePrinted: nextPrinted,
          checklistInvoiceInserted: nextInserted,
          checklistPackageSealed: nextSealed,
          checklistShippingLabel: nextLabel,
          invoicePrintedConfirmedBy:
            nextPrinted && !job.checklistInvoicePrinted ? staffName : job.invoicePrintedConfirmedBy,
          invoicePrintedAt: nextPrinted && !job.checklistInvoicePrinted ? new Date() : job.invoicePrintedAt,
          invoiceInsertedConfirmedBy:
            nextInserted && !job.checklistInvoiceInserted ? staffName : job.invoiceInsertedConfirmedBy,
          invoiceInsertedAt: nextInserted && !job.checklistInvoiceInserted ? new Date() : job.invoiceInsertedAt,
          packedBy: allChecked ? staffName : job.packedBy,
          packedAt: allChecked ? new Date() : job.packedAt,
          status: nextStatus,
          notes: b.notes !== undefined ? b.notes : job.notes,
        },
        include: {
          order: { include: { user: { select: { fullName: true, email: true } }, items: true } },
          invoice: { include: { printJobs: true } },
          packingSlip: true,
        },
      });

      if (nextPrinted && job.invoiceId) {
        await tx.printJob.updateMany({
          where: { invoiceId: job.invoiceId, status: { in: ['QUEUED', 'PRINTER_UNAVAILABLE', 'FAILED'] } },
          data: { status: 'PRINTED', printedBy: staffName, printedAt: new Date(), printerName: 'Confirmed Printed' },
        });
      }

      if (allChecked || nextSealed) {
        await tx.order.update({
          where: { id: job.orderId },
          data: { status: 'PACKED' },
        });
      }

      return f;
    });

    await logAudit({
      userId: req.user.id,
      action: 'FULFILLMENT_CHECKLIST_UPDATED',
      entityType: 'FulfillmentJob',
      entityId: job.id,
      details: { status: updated.status, nextPrinted, nextInserted },
      req,
    });

    res.json({ job: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/print-jobs/:id/confirm-printed', async (req, res, next) => {
  try {
    const job = await markPrintJobPrinted({
      printJobId: req.params.id,
      staffName: req.user.fullName,
      printerName: req.body.printerName || 'Browser Print',
    });
    res.json({ printJob: job });
  } catch (err) {
    next(err);
  }
});

router.post('/print-jobs/:id/dispatch', async (req, res, next) => {
  try {
    const job = await dispatchToLocalPrinter(req.params.id);
    res.json({ printJob: job });
  } catch (err) {
    next(err);
  }
});

router.get('/packing-slips/:id/pdf', async (req, res, next) => {
  try {
    const slip = await prisma.packingSlip.findUnique({
      where: { id: req.params.id },
      include: { order: true },
    });
    if (!slip) return res.status(404).json({ error: 'Packing slip not found' });

    const settings = await getStoreSettings();
    let relPath = slip.pdfPath;
    let absPath = relPath ? path.join(__dirname, '..', relPath.replace(/^\//, '')) : null;
    if (!absPath || !fs.existsSync(absPath)) {
      relPath = await generatePackingSlipPDF(slip, slip.order, settings);
      await prisma.packingSlip.update({ where: { id: slip.id }, data: { pdfPath: relPath } });
      absPath = path.join(__dirname, '..', relPath.replace(/^\//, ''));
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${slip.slipNumber}.pdf"`);
    fs.createReadStream(absPath).pipe(res);
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 8. COUPONS, CUSTOMERS, RETURNS, CONTENT
// ==========================================
router.get('/coupons', async (req, res, next) => {
  try {
    const coupons = await prisma.coupon.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        applicableProducts: { select: { id: true, name: true } },
        applicableCategories: { select: { id: true, name: true } },
      },
    });
    res.json({ coupons });
  } catch (err) {
    next(err);
  }
});

router.post('/coupons', async (req, res, next) => {
  try {
    const b = req.body;
    const coupon = await prisma.coupon.create({
      data: {
        code: String(b.code).trim().toUpperCase(),
        description: b.description || null,
        discountType: b.discountType,
        discountValue: Number(b.discountValue),
        minOrderValue: b.minOrderValue ? Number(b.minOrderValue) : null,
        maxDiscount: b.maxDiscount ? Number(b.maxDiscount) : null,
        usageLimit: b.usageLimit ? Number(b.usageLimit) : null,
        perUserLimit: b.perUserLimit ? Number(b.perUserLimit) : 1,
        firstOrderOnly: Boolean(b.firstOrderOnly),
        startsAt: b.startsAt ? new Date(b.startsAt) : null,
        expiresAt: b.expiresAt ? new Date(b.expiresAt) : null,
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : true,
        applicableProducts: b.productIds?.length ? { connect: b.productIds.map((id) => ({ id })) } : undefined,
        applicableCategories: b.categoryIds?.length ? { connect: b.categoryIds.map((id) => ({ id })) } : undefined,
      },
    });
    res.status(201).json({ coupon });
  } catch (err) {
    next(err);
  }
});

router.put('/coupons/:id', async (req, res, next) => {
  try {
    const b = req.body;
    const coupon = await prisma.coupon.update({
      where: { id: req.params.id },
      data: {
        description: b.description,
        discountType: b.discountType,
        discountValue: b.discountValue !== undefined ? Number(b.discountValue) : undefined,
        minOrderValue: b.minOrderValue !== undefined ? (b.minOrderValue ? Number(b.minOrderValue) : null) : undefined,
        maxDiscount: b.maxDiscount !== undefined ? (b.maxDiscount ? Number(b.maxDiscount) : null) : undefined,
        usageLimit: b.usageLimit !== undefined ? (b.usageLimit ? Number(b.usageLimit) : null) : undefined,
        firstOrderOnly: b.firstOrderOnly !== undefined ? Boolean(b.firstOrderOnly) : undefined,
        expiresAt: b.expiresAt !== undefined ? (b.expiresAt ? new Date(b.expiresAt) : null) : undefined,
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : undefined,
      },
    });
    res.json({ coupon });
  } catch (err) {
    next(err);
  }
});

router.delete('/coupons/:id', async (req, res, next) => {
  try {
    await prisma.coupon.delete({ where: { id: req.params.id } });
    res.json({ message: 'Coupon deleted' });
  } catch (err) {
    next(err);
  }
});

router.get('/customers', async (req, res, next) => {
  try {
    const customers = await prisma.user.findMany({
      where: { role: { name: 'CUSTOMER' } },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        gstin: true,
        isActive: true,
        createdAt: true,
        _count: { select: { orders: true } },
        orders: {
          select: { totalAmount: true, status: true },
        },
      },
    });
    res.json({ customers });
  } catch (err) {
    next(err);
  }
});

router.get('/returns', async (req, res, next) => {
  try {
    const returns = await prisma.returnRequest.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { fullName: true, email: true } },
        order: { include: { invoice: true } },
        creditNote: true,
      },
    });
    res.json({ returns });
  } catch (err) {
    next(err);
  }
});

router.put('/returns/:id', async (req, res, next) => {
  try {
    const { status, adminNotes, refundAmount, issueCreditNote = false } = req.body;
    const ret = await prisma.returnRequest.findUnique({
      where: { id: req.params.id },
      include: { order: { include: { invoice: true } }, creditNote: true },
    });
    if (!ret) return res.status(404).json({ error: 'Return request not found' });

    const updated = await prisma.returnRequest.update({
      where: { id: ret.id },
      data: {
        status,
        adminNotes: adminNotes !== undefined ? adminNotes : ret.adminNotes,
        refundAmount: refundAmount !== undefined ? Number(refundAmount) : ret.refundAmount,
      },
    });

    if (issueCreditNote && ret.order.invoice && !ret.creditNote) {
      const amt = Number(refundAmount || ret.refundAmount || ret.order.totalAmount);
      await issueCreditNoteForInvoice({
        invoiceId: ret.order.invoice.id,
        returnRequestId: ret.id,
        reason: ret.reason,
        refundAmount: amt,
        items: Array.isArray(ret.itemsJson) ? ret.itemsJson : [],
        actorUserId: req.user.id,
      });
    }

    const refreshed = await prisma.returnRequest.findUnique({
      where: { id: ret.id },
      include: { creditNote: true, order: true, user: { select: { fullName: true, email: true } } },
    });

    res.json({ returnRequest: refreshed });
  } catch (err) {
    next(err);
  }
});

// Instagram / Social Media Management
router.get('/social', async (req, res, next) => {
  try {
    const posts = await prisma.socialMediaPost.findMany({
      orderBy: [{ sortOrder: 'asc' }, { postedAt: 'desc' }],
    });
    res.json({ posts });
  } catch (err) {
    next(err);
  }
});

router.post('/social', async (req, res, next) => {
  try {
    const b = req.body;
    const post = await prisma.socialMediaPost.create({
      data: {
        platform: b.platform || 'INSTAGRAM',
        mediaType: b.mediaType || 'IMAGE',
        title: b.title || null,
        caption: b.caption || null,
        mediaUrl: b.mediaUrl,
        permalink: b.permalink || null,
        taggedSkus: b.taggedSkus || [],
        isLookbook: b.isLookbook !== undefined ? Boolean(b.isLookbook) : true,
        isReel: Boolean(b.isReel),
        sortOrder: Number(b.sortOrder || 0),
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : true,
      },
    });
    res.status(201).json({ post });
  } catch (err) {
    next(err);
  }
});

router.delete('/social/:id', async (req, res, next) => {
  try {
    await prisma.socialMediaPost.delete({ where: { id: req.params.id } });
    res.json({ message: 'Post deleted' });
  } catch (err) {
    next(err);
  }
});

// Banners & Testimonials
router.get('/banners', async (req, res, next) => {
  try {
    const banners = await prisma.banner.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }] });
    res.json({ banners });
  } catch (err) {
    next(err);
  }
});

router.post('/banners', async (req, res, next) => {
  try {
    const b = req.body;
    const banner = await prisma.banner.create({
      data: {
        title: b.title,
        subtitle: b.subtitle || null,
        ctaLabel: b.ctaLabel || null,
        ctaLink: b.ctaLink || null,
        imageUrl: b.imageUrl,
        placement: b.placement || 'HERO',
        sortOrder: Number(b.sortOrder || 0),
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : true,
      },
    });
    res.status(201).json({ banner });
  } catch (err) {
    next(err);
  }
});

router.delete('/banners/:id', async (req, res, next) => {
  try {
    await prisma.banner.delete({ where: { id: req.params.id } });
    res.json({ message: 'Banner deleted' });
  } catch (err) {
    next(err);
  }
});

router.get('/testimonials', async (req, res, next) => {
  try {
    const testimonials = await prisma.testimonial.findMany({ orderBy: { createdAt: 'desc' } });
    res.json({ testimonials });
  } catch (err) {
    next(err);
  }
});

router.post('/testimonials', async (req, res, next) => {
  try {
    const { author, location, quote, rating = 5, isActive = true } = req.body;
    const t = await prisma.testimonial.create({
      data: { author, location, quote, rating: Number(rating), isActive: Boolean(isActive) },
    });
    res.status(201).json({ testimonial: t });
  } catch (err) {
    next(err);
  }
});

router.delete('/testimonials/:id', async (req, res, next) => {
  try {
    await prisma.testimonial.delete({ where: { id: req.params.id } });
    res.json({ message: 'Testimonial deleted' });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// 9. STORE SETTINGS & AUDIT LOGS (ADMIN ONLY)
// ==========================================
router.get('/settings', requireRole('ADMIN'), async (req, res, next) => {
  try {
    const settings = await getStoreSettings();
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

router.put('/settings', requireRole('ADMIN'), async (req, res, next) => {
  try {
    const b = req.body;
    const settings = await prisma.storeSettings.upsert({
      where: { id: 'default' },
      create: { id: 'default' },
      update: {
        brandName: b.brandName,
        legalName: b.legalName,
        businessAddress: b.businessAddress,
        city: b.city,
        state: b.state,
        stateCode: b.stateCode,
        postalCode: b.postalCode,
        country: b.country,
        phone: b.phone,
        email: b.email,
        website: b.website,
        gstin: b.gstin ? String(b.gstin).trim().toUpperCase() : '',
        isGstRegistered: Boolean(b.isGstRegistered),
        gstInclusivePricing: b.gstInclusivePricing !== undefined ? Boolean(b.gstInclusivePricing) : true,
        defaultTaxRate: b.defaultTaxRate !== undefined ? Number(b.defaultTaxRate) : undefined,
        shippingTaxRate: b.shippingTaxRate !== undefined ? Number(b.shippingTaxRate) : undefined,
        invoicePrefix: b.invoicePrefix ? String(b.invoicePrefix).trim().toUpperCase() : undefined,
        financialYear: b.financialYear,
        invoiceNumberPadding: b.invoiceNumberPadding !== undefined ? Number(b.invoiceNumberPadding) : undefined,
        creditNotePrefix: b.creditNotePrefix ? String(b.creditNotePrefix).trim().toUpperCase() : undefined,
        authorizedSignatory: b.authorizedSignatory,
        returnPolicyText: b.returnPolicyText,
        announcementText: b.announcementText,
        codEnabled: false,
        codInvoiceTrigger: b.codInvoiceTrigger,
        mandatoryInvoiceInParcel:
          b.mandatoryInvoiceInParcel !== undefined ? Boolean(b.mandatoryInvoiceInParcel) : undefined,
        hidePricesOnPackingSlip:
          b.hidePricesOnPackingSlip !== undefined ? Boolean(b.hidePricesOnPackingSlip) : undefined,
        razorpayEnabled: b.razorpayEnabled !== undefined ? Boolean(b.razorpayEnabled) : undefined,
        stripeEnabled: b.stripeEnabled !== undefined ? Boolean(b.stripeEnabled) : undefined,
        currency: b.currency,
        defaultShippingFee: b.defaultShippingFee !== undefined ? Number(b.defaultShippingFee) : undefined,
        freeShippingThreshold: b.freeShippingThreshold !== undefined ? Number(b.freeShippingThreshold) : undefined,
        instagramHandle: b.instagramHandle,
        instagramUrl: b.instagramUrl,
      },
    });

    await logAudit({
      userId: req.user.id,
      action: 'STORE_SETTINGS_UPDATED',
      entityType: 'StoreSettings',
      entityId: 'default',
      req,
    });

    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

router.get('/audit-logs', requireRole('ADMIN'), async (req, res, next) => {
  try {
    const logs = await prisma.auditLog.findMany({
      take: 100,
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { fullName: true, email: true } } },
    });
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
