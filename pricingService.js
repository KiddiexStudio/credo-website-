const prisma = require('../config/prisma');
const { resolveStateCode } = require('../utils/gstStates');
const { getStoreSettings } = require('./storeSettingsService');

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

async function validateAndComputeCoupon({ code, userId, itemsWithProducts, subtotalAfterProductDiscounts }) {
  if (!code || !String(code).trim()) {
    return { coupon: null, couponDiscount: 0 };
  }

  const normalizedCode = String(code).trim().toUpperCase();
  const coupon = await prisma.coupon.findUnique({
    where: { code: normalizedCode },
    include: {
      applicableProducts: { select: { id: true } },
      applicableCategories: { select: { id: true } },
    },
  });

  if (!coupon || !coupon.isActive) {
    throw Object.assign(new Error('Invalid or inactive coupon code'), { statusCode: 400 });
  }

  const now = new Date();
  if (coupon.startsAt && now < coupon.startsAt) {
    throw Object.assign(new Error('Coupon is not active yet'), { statusCode: 400 });
  }
  if (coupon.expiresAt && now > coupon.expiresAt) {
    throw Object.assign(new Error('Coupon has expired'), { statusCode: 400 });
  }
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
    throw Object.assign(new Error('Coupon usage limit reached'), { statusCode: 400 });
  }

  if (userId) {
    if (coupon.firstOrderOnly) {
      const existingOrderCount = await prisma.order.count({
        where: {
          userId,
          status: { notIn: ['CANCELLED'] },
        },
      });
      if (existingOrderCount > 0) {
        throw Object.assign(new Error('This coupon is valid on first orders only'), { statusCode: 400 });
      }
    }

    if (coupon.perUserLimit !== null) {
      const userUsedCount = await prisma.couponUsage.count({
        where: { couponId: coupon.id, userId },
      });
      if (userUsedCount >= coupon.perUserLimit) {
        throw Object.assign(new Error('You have already reached the usage limit for this coupon'), { statusCode: 400 });
      }
    }
  }

  const minOrder = Number(coupon.minOrderValue || 0);
  if (subtotalAfterProductDiscounts < minOrder) {
    throw Object.assign(
      new Error(`Minimum order value of INR ${minOrder.toFixed(2)} required for this coupon`),
      { statusCode: 400 }
    );
  }

  // Filter eligible items if product or category restrictions exist
  const hasProductScope = coupon.applicableProducts.length > 0;
  const hasCategoryScope = coupon.applicableCategories.length > 0;
  const productSet = new Set(coupon.applicableProducts.map((p) => p.id));
  const categorySet = new Set(coupon.applicableCategories.map((c) => c.id));

  let eligibleAmount = 0;
  for (const line of itemsWithProducts) {
    const prodMatch = !hasProductScope || productSet.has(line.product.id);
    const catMatch = !hasCategoryScope || categorySet.has(line.product.categoryId);
    if (prodMatch && catMatch) {
      eligibleAmount += line.lineAfterProductDiscount;
    }
  }

  if (eligibleAmount <= 0) {
    throw Object.assign(new Error('Coupon does not apply to any items in your bag'), { statusCode: 400 });
  }

  let discount = 0;
  if (coupon.discountType === 'PERCENTAGE') {
    discount = round2((eligibleAmount * Number(coupon.discountValue)) / 100);
  } else {
    discount = round2(Math.min(Number(coupon.discountValue), eligibleAmount));
  }

  if (coupon.maxDiscount !== null) {
    discount = Math.min(discount, Number(coupon.maxDiscount));
  }
  discount = round2(Math.min(discount, subtotalAfterProductDiscounts));

  return { coupon, couponDiscount: discount };
}

function determineSupplyType(settings, shippingAddress) {
  const country = String(shippingAddress?.country || 'India').trim().toLowerCase();
  if (country !== 'india' && country !== 'in') {
    return {
      supplyType: 'EXPORT',
      placeOfSupply: `${shippingAddress?.city || ''}, ${shippingAddress?.country || ''}`.replace(/^,\s*/, ''),
    };
  }

  const sellerCode = resolveStateCode(settings.state, settings.stateCode);
  const buyerCode = resolveStateCode(shippingAddress?.state, shippingAddress?.stateCode);
  const buyerStateName = shippingAddress?.state || settings.state || 'India';
  const placeOfSupply = buyerCode ? `${buyerStateName} (${buyerCode})` : buyerStateName;

  if (sellerCode && buyerCode && sellerCode === buyerCode) {
    return { supplyType: 'INTRA_STATE', placeOfSupply };
  }
  if (!sellerCode && settings.state && shippingAddress?.state) {
    const same = settings.state.trim().toLowerCase() === shippingAddress.state.trim().toLowerCase();
    return { supplyType: same ? 'INTRA_STATE' : 'INTER_STATE', placeOfSupply };
  }
  // If seller state not configured yet, default to INTRA_STATE only if same or INTER_STATE otherwise
  return { supplyType: sellerCode && buyerCode ? 'INTER_STATE' : 'INTRA_STATE', placeOfSupply };
}

async function calculateOrderTotals({ items, couponCode, shippingAddress, userId }) {
  if (!items || !items.length) {
    throw Object.assign(new Error('Order must contain at least one item'), { statusCode: 400 });
  }

  const settings = await getStoreSettings();
  const variantIds = items.map((i) => i.variantId);
  const variants = await prisma.productVariant.findMany({
    where: { id: { in: variantIds }, isActive: true },
    include: {
      product: { include: { category: true } },
      inventory: true,
    },
  });

  const variantMap = new Map(variants.map((v) => [v.id, v]));
  const lines = [];
  let subtotal = 0;
  let totalProductDiscount = 0;

  for (const reqItem of items) {
    const qty = Number(reqItem.quantity);
    if (!Number.isInteger(qty) || qty <= 0) {
      throw Object.assign(new Error('Invalid item quantity'), { statusCode: 400 });
    }
    const variant = variantMap.get(reqItem.variantId);
    if (!variant || !variant.product.isActive) {
      throw Object.assign(new Error(`Selected product variant is unavailable`), { statusCode: 400 });
    }
    const available = variant.inventory ? variant.inventory.quantityAvailable : 0;
    if (available < qty) {
      throw Object.assign(
        new Error(`Insufficient stock for ${variant.product.name} (${variant.size} / ${variant.color}). Available: ${available}`),
        { statusCode: 400 }
      );
    }

    const rawPrice = Number(variant.price ?? variant.product.basePrice);
    const pct = Number(variant.product.discountPercent || 0);
    const perUnitProductDiscount = pct > 0 ? round2((rawPrice * pct) / 100) : 0;
    const effectiveUnit = round2(Math.max(0, rawPrice - perUnitProductDiscount));
    const lineGross = round2(rawPrice * qty);
    const lineProdDiscount = round2(perUnitProductDiscount * qty);
    const lineAfterProductDiscount = round2(effectiveUnit * qty);

    subtotal = round2(subtotal + lineGross);
    totalProductDiscount = round2(totalProductDiscount + lineProdDiscount);

    lines.push({
      variant,
      product: variant.product,
      quantity: qty,
      unitPrice: rawPrice,
      perUnitProductDiscount,
      effectiveUnit,
      lineGross,
      lineProdDiscount,
      lineAfterProductDiscount,
      taxRate: Number(variant.product.taxRate ?? settings.defaultTaxRate ?? 0),
    });
  }

  const subtotalAfterProductDiscounts = round2(subtotal - totalProductDiscount);

  const { coupon, couponDiscount } = await validateAndComputeCoupon({
    code: couponCode,
    userId,
    itemsWithProducts: lines,
    subtotalAfterProductDiscounts,
  });

  // Shipping charge calculation
  const freeThreshold = Number(settings.freeShippingThreshold || 0);
  const netMerchandise = round2(Math.max(0, subtotalAfterProductDiscounts - couponDiscount));
  const shippingCharge =
    freeThreshold > 0 && netMerchandise >= freeThreshold
      ? 0
      : round2(Number(settings.defaultShippingFee || 0));

  const { supplyType, placeOfSupply } = determineSupplyType(settings, shippingAddress);

  // Allocate coupon discount proportionally across lines for exact per-item GST calculation
  let remainingCoupon = couponDiscount;
  let totalTaxable = 0;
  let totalCgst = 0;
  let totalSgst = 0;
  let totalIgst = 0;
  let totalTax = 0;

  const computedLines = lines.map((line, index) => {
    let allocatedCoupon = 0;
    if (couponDiscount > 0 && subtotalAfterProductDiscounts > 0) {
      if (index === lines.length - 1) {
        allocatedCoupon = round2(remainingCoupon);
      } else {
        allocatedCoupon = round2((line.lineAfterProductDiscount / subtotalAfterProductDiscounts) * couponDiscount);
        remainingCoupon = round2(remainingCoupon - allocatedCoupon);
      }
    }

    const totalLineDiscount = round2(line.lineProdDiscount + allocatedCoupon);
    const netLineAmount = round2(Math.max(0, line.lineGross - totalLineDiscount));
    const effectiveRate = supplyType === 'EXPORT' ? 0 : line.taxRate;

    let taxableValue = netLineAmount;
    let lineTax = 0;
    let lineTotal = netLineAmount;

    if (effectiveRate > 0) {
      if (settings.gstInclusivePricing) {
        taxableValue = round2(netLineAmount / (1 + effectiveRate / 100));
        lineTax = round2(netLineAmount - taxableValue);
        lineTotal = netLineAmount;
      } else {
        taxableValue = netLineAmount;
        lineTax = round2((taxableValue * effectiveRate) / 100);
        lineTotal = round2(taxableValue + lineTax);
      }
    }

    let cgstRate = 0;
    let cgstAmount = 0;
    let sgstRate = 0;
    let sgstAmount = 0;
    let igstRate = 0;
    let igstAmount = 0;

    if (lineTax > 0) {
      if (supplyType === 'INTRA_STATE') {
        cgstRate = round2(effectiveRate / 2);
        sgstRate = round2(effectiveRate / 2);
        cgstAmount = round2(lineTax / 2);
        sgstAmount = round2(lineTax - cgstAmount);
      } else if (supplyType === 'INTER_STATE') {
        igstRate = effectiveRate;
        igstAmount = lineTax;
      }
    }

    totalTaxable = round2(totalTaxable + taxableValue);
    totalCgst = round2(totalCgst + cgstAmount);
    totalSgst = round2(totalSgst + sgstAmount);
    totalIgst = round2(totalIgst + igstAmount);
    totalTax = round2(totalTax + lineTax);

    return {
      variantId: line.variant.id,
      productName: line.product.name,
      sku: line.variant.sku,
      size: line.variant.size,
      color: line.variant.color,
      hsnCode: line.product.hsnCode || '6203',
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      discountAmount: totalLineDiscount,
      taxableAmount: taxableValue,
      taxRate: effectiveRate,
      cgstRate,
      cgstAmount,
      sgstRate,
      sgstAmount,
      igstRate,
      igstAmount,
      taxAmount: lineTax,
      totalAmount: lineTotal,
    };
  });

  // Shipping tax calculation
  const shipRate = supplyType === 'EXPORT' ? 0 : Number(settings.shippingTaxRate || 0);
  let shippingTaxable = shippingCharge;
  let shippingTax = 0;
  let shippingFinal = shippingCharge;
  if (shippingCharge > 0 && shipRate > 0) {
    if (settings.gstInclusivePricing) {
      shippingTaxable = round2(shippingCharge / (1 + shipRate / 100));
      shippingTax = round2(shippingCharge - shippingTaxable);
      shippingFinal = shippingCharge;
    } else {
      shippingTaxable = shippingCharge;
      shippingTax = round2((shippingCharge * shipRate) / 100);
      shippingFinal = round2(shippingCharge + shippingTax);
    }
    if (supplyType === 'INTRA_STATE') {
      const half = round2(shippingTax / 2);
      totalCgst = round2(totalCgst + half);
      totalSgst = round2(totalSgst + (shippingTax - half));
    } else if (supplyType === 'INTER_STATE') {
      totalIgst = round2(totalIgst + shippingTax);
    }
    totalTaxable = round2(totalTaxable + shippingTaxable);
    totalTax = round2(totalTax + shippingTax);
  } else {
    totalTaxable = round2(totalTaxable + shippingTaxable);
  }

  const linesTotal = computedLines.reduce((acc, l) => round2(acc + l.totalAmount), 0);
  const totalAmount = round2(linesTotal + shippingFinal);

  return {
    settings,
    coupon,
    currency: settings.currency || 'INR',
    subtotal,
    productDiscount: totalProductDiscount,
    couponDiscount,
    shippingCharge: shippingFinal,
    shippingTaxable,
    shippingTax,
    taxableAmount: totalTaxable,
    cgstAmount: totalCgst,
    sgstAmount: totalSgst,
    igstAmount: totalIgst,
    taxAmount: totalTax,
    totalAmount,
    supplyType,
    placeOfSupply,
    lines: computedLines,
  };
}

module.exports = {
  calculateOrderTotals,
  validateAndComputeCoupon,
  determineSupplyType,
  round2,
};
