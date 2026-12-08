const prisma = require('../config/prisma');
const { getStoreSettings } = require('./storeSettingsService');
const { getNextSequenceNumber } = require('./invoiceSequenceService');
const { determineSupplyType, round2 } = require('./pricingService');
const { amountToWords } = require('../utils/indianNumberToWords');
const { generateInvoicePDF, generatePackingSlipPDF, generateCreditNotePDF } = require('../invoices/pdfGenerator');
const { sendInvoiceEmail } = require('../email/emailService');
const { logAudit } = require('../utils/audit');

function isOrderEligibleForInvoice(order, settings) {
  if (!order) return { eligible: false, reason: 'Order not found' };
  if (['CANCELLED', 'REFUNDED'].includes(order.status)) {
    return { eligible: false, reason: `Order is ${order.status}` };
  }
  if (order.paymentMethod === 'COD') {
    if (order.paymentStatus === 'FAILED') {
      return { eligible: false, reason: 'Payment failed' };
    }
    if (settings.codInvoiceTrigger === 'ON_DELIVERY') {
      const ok = order.status === 'DELIVERED' || order.paymentStatus === 'COD_COLLECTED';
      return ok
        ? { eligible: true }
        : { eligible: false, reason: 'COD invoice configured for issuance on delivery' };
    }
    // ON_CONFIRMATION
    const confirmed = ['CONFIRMED', 'PROCESSING', 'INVOICE_GENERATED', 'PACKED', 'SHIPPED', 'DELIVERED'].includes(
      order.status
    );
    return confirmed ? { eligible: true } : { eligible: false, reason: 'COD order awaiting confirmation' };
  }

  // Online payments (RAZORPAY / STRIPE)
  if (order.paymentStatus === 'CAPTURED') {
    return { eligible: true };
  }
  return { eligible: false, reason: `Online payment not verified/captured (status: ${order.paymentStatus})` };
}

async function issueInvoiceForOrder(orderId, { actorUserId = null, skipEmail = false } = {}) {
  const settings = await getStoreSettings();

  const existing = await prisma.invoice.findUnique({
    where: { orderId },
    include: { items: true, order: true },
  });
  if (existing) {
    return existing;
  }

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      user: true,
      items: true,
    },
  });

  const check = isOrderEligibleForInvoice(order, settings);
  if (!check.eligible) {
    throw Object.assign(new Error(`Cannot issue invoice: ${check.reason}`), { statusCode: 400 });
  }

  const shippingAddress = order.shippingAddress || {};
  const billingAddress = order.billingAddress || shippingAddress;
  const { supplyType, placeOfSupply } = determineSupplyType(settings, shippingAddress);

  const isGstInvoice = Boolean(settings.isGstRegistered && settings.gstin && settings.gstin.trim());
  const sellerSnapshot = {
    brandName: settings.brandName || 'CREDO',
    legalName: settings.legalName || settings.brandName || 'CREDO',
    businessAddress: settings.businessAddress,
    city: settings.city,
    state: settings.state,
    stateCode: settings.stateCode,
    postalCode: settings.postalCode,
    country: settings.country,
    phone: settings.phone,
    email: settings.email,
    website: settings.website,
    gstin: settings.gstin,
    isGstRegistered: isGstInvoice,
    returnPolicyText: settings.returnPolicyText,
    authorizedSignatory: settings.authorizedSignatory,
    instagramHandle: settings.instagramHandle,
  };

  const buyerSnapshot = {
    fullName: order.user.fullName,
    email: order.user.email,
    phone: order.user.phone || billingAddress.phone || shippingAddress.phone || '',
    gstin: order.customerGstNumber || billingAddress.gstin || '',
    billingAddress,
    shippingAddress,
  };

  let totalCgst = 0;
  let totalSgst = 0;
  let totalIgst = 0;

  const invoiceItemsData = order.items.map((item) => {
    const rate = Number(item.taxRate || 0);
    const taxAmt = Number(item.taxAmount || 0);
    let cgstRate = 0;
    let cgstAmount = 0;
    let sgstRate = 0;
    let sgstAmount = 0;
    let igstRate = 0;
    let igstAmount = 0;

    if (taxAmt > 0) {
      if (supplyType === 'INTRA_STATE') {
        cgstRate = round2(rate / 2);
        sgstRate = round2(rate / 2);
        cgstAmount = round2(taxAmt / 2);
        sgstAmount = round2(taxAmt - cgstAmount);
      } else if (supplyType === 'INTER_STATE') {
        igstRate = rate;
        igstAmount = taxAmt;
      }
    }

    totalCgst = round2(totalCgst + cgstAmount);
    totalSgst = round2(totalSgst + sgstAmount);
    totalIgst = round2(totalIgst + igstAmount);

    return {
      productName: item.productName,
      sku: item.sku,
      size: item.size,
      color: item.color,
      hsnCode: item.hsnCode || '6203',
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discountAmount: item.discountAmount,
      taxableValue: item.taxableAmount,
      taxRate: rate,
      cgstRate,
      cgstAmount,
      sgstRate,
      sgstAmount,
      igstRate,
      igstAmount,
      totalAmount: item.totalAmount,
    };
  });

  // Allocate any shipping tax into CGST/SGST or IGST
  const itemsTaxSum = round2(totalCgst + totalSgst + totalIgst);
  const orderTax = Number(order.taxAmount || 0);
  const shippingTax = round2(Math.max(0, orderTax - itemsTaxSum));
  const shipRate = Number(settings.shippingTaxRate || 0);
  const shippingCharge = Number(order.shippingCharge || 0);
  const shippingTaxable =
    shippingCharge > 0 && shippingTax > 0 ? round2(shippingCharge - shippingTax) : shippingCharge;

  if (shippingTax > 0) {
    if (supplyType === 'INTRA_STATE') {
      const half = round2(shippingTax / 2);
      totalCgst = round2(totalCgst + half);
      totalSgst = round2(totalSgst + (shippingTax - half));
    } else if (supplyType === 'INTER_STATE') {
      totalIgst = round2(totalIgst + shippingTax);
    }
  }

  const taxDisclaimer = isGstInvoice
    ? 'Computer-generated Tax Invoice. Verify GST settings before statutory filing. E-Invoice IRN not claimed unless integrated.'
    : 'Computer-generated Retail Invoice. Seller GSTIN not configured/registered in Store Settings.';

  const paymentStatusLabel =
    order.paymentStatus === 'CAPTURED' || order.paymentStatus === 'COD_COLLECTED'
      ? 'PAID'
      : order.paymentMethod === 'COD'
      ? 'CASH ON DELIVERY (DUE ON DELIVERY)'
      : order.paymentStatus;

  const created = await prisma.$transaction(async (tx) => {
    // Re-check inside transaction to avoid race conditions
    const doubleCheck = await tx.invoice.findUnique({ where: { orderId: order.id } });
    if (doubleCheck) return doubleCheck;

    const invoiceNumber = await getNextSequenceNumber(tx, {
      prefix: settings.invoicePrefix || 'CREDO',
      financialYear: settings.financialYear || '2026-27',
      padding: settings.invoiceNumberPadding || 4,
      sequenceType: 'INVOICE',
    });

    const slipNumber = `PS-${order.orderNumber}`;

    const invoice = await tx.invoice.create({
      data: {
        invoiceNumber,
        orderId: order.id,
        isImmutable: true,
        isGstInvoice,
        supplyType,
        placeOfSupply,
        currency: order.currency,
        sellerSnapshot,
        buyerSnapshot,
        subtotal: order.subtotal,
        productDiscount: order.productDiscount,
        couponDiscount: order.couponDiscount,
        shippingCharge: order.shippingCharge,
        shippingTaxable,
        shippingTax,
        taxableAmount: order.taxableAmount,
        cgstAmount: totalCgst,
        sgstAmount: totalSgst,
        igstAmount: totalIgst,
        totalTax: order.taxAmount,
        totalAmount: order.totalAmount,
        amountInWords: amountToWords(order.totalAmount, order.currency),
        paymentStatusLabel,
        paymentMethodLabel: order.paymentMethod,
        taxDisclaimer,
        items: { create: invoiceItemsData },
      },
      include: { items: true, order: true },
    });

    const packingSlip = await tx.packingSlip.upsert({
      where: { orderId: order.id },
      create: {
        slipNumber,
        orderId: order.id,
        hidePrices: settings.hidePricesOnPackingSlip,
        itemsJson: order.items.map((it) => ({
          productName: it.productName,
          sku: it.sku,
          size: it.size,
          color: it.color,
          quantity: it.quantity,
          totalAmount: Number(it.totalAmount),
        })),
        shippingAddress,
      },
      update: {},
    });

    await tx.fulfillmentJob.upsert({
      where: { orderId: order.id },
      create: {
        orderId: order.id,
        invoiceId: invoice.id,
        packingSlipId: packingSlip.id,
        status: 'AWAITING_PRINT',
        checklistInvoiceGenerated: true,
        checklistInvoicePrinted: false,
        checklistInvoiceInserted: false,
      },
      update: {
        invoiceId: invoice.id,
        packingSlipId: packingSlip.id,
        status: 'AWAITING_PRINT',
        checklistInvoiceGenerated: true,
      },
    });

    // Queue print job (status QUEUED — never marked PRINTED until physically printed/confirmed!)
    await tx.printJob.create({
      data: {
        invoiceId: invoice.id,
        packingSlipId: packingSlip.id,
        documentType: 'INVOICE_A4',
        format: 'A4',
        status: 'QUEUED',
      },
    });

    await tx.order.update({
      where: { id: order.id },
      data: {
        status: ['PACKED', 'SHIPPED', 'DELIVERED'].includes(order.status) ? order.status : 'INVOICE_GENERATED',
      },
    });

    return { invoice, packingSlip };
  });

  if (created.invoiceNumber) {
    // Already existed branch
    return created;
  }

  const { invoice, packingSlip } = created;

  // Generate PDF files (A4, A5, and Packing Slip)
  const [pdfPathA4, pdfPathA5, slipPdfPath] = await Promise.all([
    generateInvoicePDF(invoice, { format: 'A4' }),
    generateInvoicePDF(invoice, { format: 'A5' }),
    generatePackingSlipPDF(packingSlip, order, sellerSnapshot),
  ]);

  const updatedInvoice = await prisma.invoice.update({
    where: { id: invoice.id },
    data: { pdfPathA4, pdfPathA5 },
    include: { items: true, order: true },
  });

  await prisma.packingSlip.update({
    where: { id: packingSlip.id },
    data: { pdfPath: slipPdfPath },
  });

  await logAudit({
    userId: actorUserId,
    action: 'INVOICE_ISSUED',
    entityType: 'Invoice',
    entityId: updatedInvoice.id,
    details: {
      invoiceNumber: updatedInvoice.invoiceNumber,
      orderId: order.id,
      orderNumber: order.orderNumber,
      totalAmount: Number(updatedInvoice.totalAmount),
    },
  });

  if (!skipEmail && order.user?.email) {
    await sendInvoiceEmail({
      invoice: updatedInvoice,
      order,
      recipientEmail: order.user.email,
      recipientName: order.user.fullName,
    });
  }

  return updatedInvoice;
}

async function issueCreditNoteForInvoice({
  invoiceId,
  returnRequestId = null,
  reason,
  refundAmount,
  items = [],
  actorUserId = null,
}) {
  const settings = await getStoreSettings();
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: { items: true, order: true, creditNotes: true },
  });

  if (!invoice) {
    throw Object.assign(new Error('Original invoice not found'), { statusCode: 404 });
  }

  const alreadyCredited = invoice.creditNotes.reduce((sum, cn) => round2(sum + Number(cn.refundAmount)), 0);
  const maxRemaining = round2(Number(invoice.totalAmount) - alreadyCredited);
  const amt = round2(Number(refundAmount));

  if (amt <= 0 || amt > maxRemaining) {
    throw Object.assign(
      new Error(`Credit note amount (${amt}) must be between 0.01 and remaining refundable amount (${maxRemaining})`),
      { statusCode: 400 }
    );
  }

  // Proportional tax reversal based on original invoice ratio
  const ratio = Number(invoice.totalAmount) > 0 ? amt / Number(invoice.totalAmount) : 0;
  const taxableAmount = round2(Number(invoice.taxableAmount) * ratio);
  const cgstAmount = round2(Number(invoice.cgstAmount) * ratio);
  const sgstAmount = round2(Number(invoice.sgstAmount) * ratio);
  const igstAmount = round2(Number(invoice.igstAmount) * ratio);
  const totalTax = round2(cgstAmount + sgstAmount + igstAmount);

  const creditNote = await prisma.$transaction(async (tx) => {
    const creditNoteNumber = await getNextSequenceNumber(tx, {
      prefix: settings.creditNotePrefix || 'CREDO-CN',
      financialYear: settings.financialYear || '2026-27',
      padding: settings.invoiceNumberPadding || 4,
      sequenceType: 'CREDIT_NOTE',
    });

    const cn = await tx.creditNote.create({
      data: {
        creditNoteNumber,
        invoiceId: invoice.id,
        returnRequestId,
        reason,
        taxableAmount,
        cgstAmount,
        sgstAmount,
        igstAmount,
        totalTax,
        refundAmount: amt,
        amountInWords: amountToWords(amt, invoice.currency),
        itemsJson: items.length
          ? items
          : [{ description: `Refund adjustment against ${invoice.invoiceNumber}`, quantity: 1, amount: amt }],
        issuedBy: actorUserId,
      },
    });

    const newCreditedTotal = round2(alreadyCredited + amt);
    const fullCredit = newCreditedTotal >= Number(invoice.totalAmount);

    await tx.invoice.update({
      where: { id: invoice.id },
      data: {
        status: fullCredit ? 'CREDITED' : 'PARTIALLY_CREDITED',
      },
    });

    if (fullCredit) {
      await tx.order.update({
        where: { id: invoice.orderId },
        data: { status: 'REFUNDED', paymentStatus: 'REFUNDED' },
      });
    } else {
      await tx.order.update({
        where: { id: invoice.orderId },
        data: { paymentStatus: 'PARTIALLY_REFUNDED' },
      });
    }

    return cn;
  });

  const pdfPath = await generateCreditNotePDF(creditNote, invoice);
  const updatedCN = await prisma.creditNote.update({
    where: { id: creditNote.id },
    data: { pdfPath },
  });

  await logAudit({
    userId: actorUserId,
    action: 'CREDIT_NOTE_ISSUED',
    entityType: 'CreditNote',
    entityId: updatedCN.id,
    details: {
      creditNoteNumber: updatedCN.creditNoteNumber,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      refundAmount: amt,
      reason,
    },
  });

  return updatedCN;
}

module.exports = {
  isOrderEligibleForInvoice,
  issueInvoiceForOrder,
  issueCreditNoteForInvoice,
};
