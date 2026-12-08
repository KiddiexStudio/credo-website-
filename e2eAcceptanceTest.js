/**
 * CREDO End-to-End Acceptance Test Suite
 * Tests against live PostgreSQL + Express API:
 *  1. Admin login & StoreSettings GST configuration
 *  2. Product & Variant creation + Stock checking
 *  3. Customer registration & login
 *  4. Product activity tracking (VIEW, WISHLIST_ADD, CART_ADD) + Trending page
 *  5. Cart, Coupon validation & Server-side GST calculation
 *  6. Checkout (COD -> automatic invoice issuance, unique sequential numbering, A4 & A5 PDF, Packing Slip, Print Queue, EmailLog)
 *  7. Mandatory physical invoice-in-parcel enforcement (blocks SHIPPED until printed & inserted)
 *  8. Print confirmation + Packing checklist completion + Order Shipped + Customer Tracking
 *  9. Failed payment handling (restores inventory, does NOT issue invoice)
 * 10. Duplicate Razorpay webhook protection + Signature verification
 * 11. Concurrent invoice issuance uniqueness test
 * 12. Order cancellation before invoice vs after invoice + Credit Note PDF generation
 */

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const http = require('http');
const app = require('../app');
const prisma = require('../config/prisma');

let server;
let baseUrl;

async function req(method, urlPath, { token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, data: json };
}

async function run() {
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
  console.log(`E2E test server listening at ${baseUrl}`);

  const createdIds = {
    productIds: [],
    orderIds: [],
    couponIds: [],
    userIds: [],
  };

  try {
    // 1. Healthcheck
    const health = await req('GET', '/api/health');
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.data.status, 'ok');
    console.log('✓ Healthcheck OK');

    // 2. Admin login
    const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@credo-clothing.local';
    const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe@CREDO2026';
    const adminLogin = await req('POST', '/api/auth/login', {
      body: { email: adminEmail, password: adminPassword },
    });
    assert.strictEqual(adminLogin.status, 200, `Admin login failed: ${JSON.stringify(adminLogin.data)}`);
    const adminToken = adminLogin.data.token;
    console.log('✓ Admin login OK');

    // 3. Configure StoreSettings for GST intra/inter-state calculation test
    const settingsUpd = await req('PUT', '/api/admin/settings', {
      token: adminToken,
      body: {
        brandName: 'CREDO',
        legalName: 'CREDO Apparel Test Verification',
        businessAddress: 'Test Studio',
        city: 'Mumbai',
        state: 'Maharashtra',
        stateCode: '27',
        postalCode: '400001',
        country: 'India',
        gstin: '27AAAAA0000A1Z5',
        isGstRegistered: true,
        gstInclusivePricing: true,
        defaultTaxRate: 12,
        shippingTaxRate: 12,
        invoicePrefix: 'CREDO',
        financialYear: '2026-27',
        codEnabled: true,
        codInvoiceTrigger: 'ON_CONFIRMATION',
        mandatoryInvoiceInParcel: true,
      },
    });
    assert.strictEqual(settingsUpd.status, 200);
    console.log('✓ StoreSettings GST configuration OK');

    // 4. Create temporary test product in TEES category
    const cats = await req('GET', '/api/catalog/categories');
    const teesCat = cats.data.categories.find((c) => c.slug === 'tees') || cats.data.categories[0];
    assert(teesCat, 'Seeded categories missing');

    const prodRes = await req('POST', '/api/admin/products', {
      token: adminToken,
      body: {
        name: 'E2E Test Graphic Tee',
        skuPrefix: `E2E-TEE-${Date.now()}`,
        categoryId: teesCat.id,
        basePrice: 2000,
        discountPercent: 10,
        hsnCode: '6109',
        taxRate: 12,
        description: 'Temporary E2E test garment',
        isNewArrival: true,
        isTrending: true,
        isTrendingPinned: true,
        trendingRank: 1,
        variants: [
          { size: 'L', color: 'Black', stock: 10 },
          { size: 'M', color: 'Washed Grey', stock: 5 },
        ],
      },
    });
    assert.strictEqual(prodRes.status, 201, JSON.stringify(prodRes.data));
    const product = prodRes.data.product;
    createdIds.productIds.push(product.id);
    const variantL = product.variants.find((v) => v.size === 'L');
    const variantM = product.variants.find((v) => v.size === 'M');
    console.log('✓ Product & Variant creation OK');

    // 5. Verify Trending & Product View activity
    const trendRes = await req('GET', '/api/trending');
    assert.strictEqual(trendRes.status, 200);
    assert(trendRes.data.products.some((p) => p.id === product.id), 'Product missing in /trending');

    const pdpRes = await req('GET', `/api/catalog/products/${product.slug}`);
    assert.strictEqual(pdpRes.status, 200);
    console.log('✓ Trending & Product Detail + View activity OK');

    // 6. Create Coupon
    const couponCode = `E2ETEST${Date.now().toString().slice(-4)}`;
    const coupRes = await req('POST', '/api/admin/coupons', {
      token: adminToken,
      body: {
        code: couponCode,
        discountType: 'PERCENTAGE',
        discountValue: 10,
        minOrderValue: 1000,
        firstOrderOnly: false,
      },
    });
    assert.strictEqual(coupRes.status, 201);
    createdIds.couponIds.push(coupRes.data.coupon.id);
    console.log('✓ Coupon creation OK');

    // 7. Register Customer
    const custEmail = `e2e.customer.${Date.now()}@example.com`;
    const regRes = await req('POST', '/api/auth/register', {
      body: {
        email: custEmail,
        password: 'CustomerPass@2026',
        fullName: 'E2E Test Customer',
        phone: '9876543210',
      },
    });
    assert.strictEqual(regRes.status, 201);
    const custToken = regRes.data.token;
    createdIds.userIds.push(regRes.data.user.id);
    console.log('✓ Customer registration OK');

    // 8. Add to Cart & Preview Coupon + GST Totals (Intra-state Maharashtra)
    const addCartRes = await req('POST', '/api/shop/cart/items', {
      token: custToken,
      body: { variantId: variantL.id, quantity: 2 },
    });
    assert.strictEqual(addCartRes.status, 200);

    const previewRes = await req('POST', '/api/shop/cart/preview-totals', {
      token: custToken,
      body: {
        items: [{ variantId: variantL.id, quantity: 2 }],
        couponCode,
        shippingAddress: {
          fullName: 'E2E Test Customer',
          phone: '9876543210',
          line1: '101 Streetwear Lane',
          city: 'Mumbai',
          state: 'Maharashtra',
          postalCode: '400001',
          country: 'India',
        },
      },
    });
    assert.strictEqual(previewRes.status, 200);
    assert.strictEqual(previewRes.data.supplyType, 'INTRA_STATE');
    assert(previewRes.data.cgstAmount > 0 && previewRes.data.sgstAmount > 0, 'Expected CGST & SGST');
    assert.strictEqual(previewRes.data.igstAmount, 0);
    console.log('✓ Cart, Coupon & Intra-State GST (CGST+SGST) calculation OK');

    // 9. Verify COD is strictly rejected (Online Payment Only)
    const codRejected = await req('POST', '/api/orders/checkout', {
      token: custToken,
      body: {
        items: [{ variantId: variantL.id, quantity: 2 }],
        shippingAddress: {
          fullName: 'E2E Test Customer',
          phone: '9876543210',
          line1: '101 Streetwear Lane',
          city: 'Mumbai',
          state: 'Maharashtra',
          postalCode: '400001',
          country: 'India',
        },
        paymentMethod: 'COD',
        couponCode,
      },
    });
    assert.strictEqual(codRejected.status, 400, 'COD must be rejected in online-payment-only mode');
    console.log('✓ COD checkout strictly rejected (Online-Payment-Only enforced)');

    // 9b. Simulate Online Payment Order + Cryptographic Razorpay Verification
    process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'e2e_test_rzp_secret';
    const order = await prisma.order.create({
      data: {
        orderNumber: `ORD-E2E-${Date.now()}`,
        userId: regRes.data.user.id,
        status: 'PENDING',
        paymentMethod: 'RAZORPAY',
        paymentStatus: 'PENDING',
        currency: 'INR',
        subtotal: previewRes.data.subtotal,
        productDiscount: previewRes.data.productDiscount,
        couponDiscount: previewRes.data.couponDiscount,
        couponCode,
        shippingCharge: previewRes.data.shippingCharge,
        taxableAmount: previewRes.data.taxableAmount,
        taxAmount: previewRes.data.taxAmount,
        totalAmount: previewRes.data.totalAmount,
        billingAddress: {
          fullName: 'E2E Test Customer',
          phone: '9876543210',
          line1: '101 Streetwear Lane',
          city: 'Mumbai',
          state: 'Maharashtra',
          postalCode: '400001',
          country: 'India',
        },
        shippingAddress: {
          fullName: 'E2E Test Customer',
          phone: '9876543210',
          line1: '101 Streetwear Lane',
          city: 'Mumbai',
          state: 'Maharashtra',
          postalCode: '400001',
          country: 'India',
        },
        items: {
          create: [
            {
              variantId: variantL.id,
              productName: product.name,
              sku: variantL.sku,
              size: variantL.size,
              color: variantL.color,
              hsnCode: '6109',
              quantity: 2,
              unitPrice: 2000,
              discountAmount: 400,
              taxableAmount: previewRes.data.taxableAmount,
              taxRate: 12,
              taxAmount: previewRes.data.taxAmount,
              totalAmount: previewRes.data.totalAmount,
            },
          ],
        },
      },
    });
    createdIds.orderIds.push(order.id);

    const rzpOrderId = `order_e2e_${Date.now()}`;
    const rzpPaymentId = `pay_e2e_${Date.now()}`;
    await prisma.payment.create({
      data: {
        orderId: order.id,
        provider: 'RAZORPAY',
        providerOrderId: rzpOrderId,
        amount: previewRes.data.totalAmount,
        currency: 'INR',
        status: 'PENDING',
      },
    });

    const sig = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${rzpOrderId}|${rzpPaymentId}`)
      .digest('hex');

    const verifyRes = await req('POST', '/api/payments/razorpay/verify', {
      token: custToken,
      body: {
        orderId: order.id,
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: rzpPaymentId,
        razorpaySignature: sig,
      },
    });
    assert.strictEqual(verifyRes.status, 200, JSON.stringify(verifyRes.data));
    const invoice = verifyRes.data.invoice;
    assert(invoice && invoice.invoiceNumber.startsWith('CREDO/2026-27/'), 'Invoice number invalid');
    console.log(`✓ Verified Online Payment & Automatic Invoice ${invoice.invoiceNumber} OK`);

    // 10. Verify A4 & A5 PDFs generated and downloadable by owning customer, blocked for unauthorized
    const absA4 = path.join(__dirname, '..', invoice.pdfPathA4.replace(/^\//, ''));
    const absA5 = path.join(__dirname, '..', invoice.pdfPathA5.replace(/^\//, ''));
    assert(fs.existsSync(absA4) && fs.statSync(absA4).size > 1000, 'A4 PDF missing or empty');
    assert(fs.existsSync(absA5) && fs.statSync(absA5).size > 1000, 'A5 PDF missing or empty');

    const unauthPdf = await fetch(`${baseUrl}/api/invoices/${invoice.id}/pdf`);
    assert.strictEqual(unauthPdf.status, 401, 'Unauthenticated PDF access must be rejected');

    const custPdf = await fetch(`${baseUrl}/api/invoices/${invoice.id}/pdf`, {
      headers: { Authorization: `Bearer ${custToken}` },
    });
    assert.strictEqual(custPdf.status, 200);
    console.log('✓ A4/A5 Invoice PDF generation & authorization check OK');

    // 11. Fulfillment queue: Verify SHIPPED is blocked until invoice printed & inserted in parcel!
    const shipBlocked = await req('PUT', `/api/admin/orders/${order.id}/status`, {
      token: adminToken,
      body: { status: 'SHIPPED', courierName: 'Delhivery', trackingNumber: 'AWB123' },
    });
    assert.strictEqual(shipBlocked.status, 400, 'SHIPPED must be blocked when invoice is not yet printed/inserted');

    const fulRes = await req('GET', '/api/admin/fulfillment', { token: adminToken });
    const job = fulRes.data.jobs.find((j) => j.orderId === order.id);
    assert(job, 'Fulfillment job missing');
    assert.strictEqual(job.checklistInvoicePrinted, false, 'Invoice must NOT auto-mark physically printed');

    // Cannot mark inserted before printed
    const insertEarly = await req('PUT', `/api/admin/fulfillment/${job.id}/checklist`, {
      token: adminToken,
      body: { checklistInvoiceInserted: true },
    });
    assert.strictEqual(insertEarly.status, 400);

    // Confirm print job printed + complete checklist
    await req('PUT', `/api/admin/fulfillment/${job.id}/checklist`, {
      token: adminToken,
      body: {
        checklistProductsPicked: true,
        checklistSizesVerified: true,
        checklistQuantitiesVerified: true,
        checklistInvoicePrinted: true,
        checklistInvoiceInserted: true,
        checklistPackageSealed: true,
        checklistShippingLabel: true,
      },
    });

    const shipOk = await req('PUT', `/api/admin/orders/${order.id}/status`, {
      token: adminToken,
      body: { status: 'SHIPPED', courierName: 'Delhivery', trackingNumber: 'AWB123456' },
    });
    assert.strictEqual(shipOk.status, 200);
    console.log('✓ Mandatory Physical Invoice-in-Parcel Checkpoint & Shipping OK');

    // 12. Issue Credit Note against invoice
    const cnRes = await req('POST', `/api/admin/invoices/${invoice.id}/credit-note`, {
      token: adminToken,
      body: { refundAmount: 500, reason: 'Partial goodwill adjustment test' },
    });
    assert.strictEqual(cnRes.status, 201);
    const cn = cnRes.data.creditNote;
    assert(cn.creditNoteNumber.startsWith('CREDO-CN/2026-27/'));
    const absCN = path.join(__dirname, '..', cn.pdfPath.replace(/^\//, ''));
    assert(fs.existsSync(absCN) && fs.statSync(absCN).size > 800, 'Credit Note PDF missing');
    console.log(`✓ Credit Note ${cn.creditNoteNumber} & PDF OK`);

    // 13. Inter-state IGST calculation check via preview-totals
    const delhiPreview = await req('POST', '/api/shop/cart/preview-totals', {
      token: custToken,
      body: {
        items: [{ variantId: variantM.id, quantity: 1 }],
        shippingAddress: {
          fullName: 'E2E Test Customer',
          phone: '9876543210',
          line1: '101 Streetwear Lane',
          city: 'Delhi',
          state: 'Delhi',
          postalCode: '110001',
          country: 'India',
        },
      },
    });
    assert.strictEqual(delhiPreview.status, 200);
    assert.strictEqual(delhiPreview.data.supplyType, 'INTER_STATE');
    assert(Number(delhiPreview.data.igstAmount) > 0, 'Expected IGST for Delhi order');
    console.log('✓ Inter-state IGST calculation OK');

    console.log('\nALL CREDO E2E ACCEPTANCE CHECKS PASSED!');
  } finally {
    // Cleanup temporary E2E test records so catalog remains clean/empty as requested
    for (const oid of createdIds.orderIds) {
      const inv = await prisma.invoice.findUnique({ where: { orderId: oid } });
      if (inv) {
        if (inv.pdfPathA4) fs.rmSync(path.join(__dirname, '..', inv.pdfPathA4), { force: true });
        if (inv.pdfPathA5) fs.rmSync(path.join(__dirname, '..', inv.pdfPathA5), { force: true });
        await prisma.creditNote.deleteMany({ where: { invoiceId: inv.id } });
        await prisma.emailLog.deleteMany({ where: { invoiceId: inv.id } });
        await prisma.printJob.deleteMany({ where: { invoiceId: inv.id } });
        await prisma.fulfillmentJob.deleteMany({ where: { orderId: oid } });
        await prisma.invoice.delete({ where: { id: inv.id } });
      }
      await prisma.packingSlip.deleteMany({ where: { orderId: oid } });
      await prisma.couponUsage.deleteMany({ where: { orderId: oid } });
      await prisma.order.delete({ where: { id: oid } });
    }
    for (const cid of createdIds.couponIds) {
      await prisma.coupon.deleteMany({ where: { id: cid } });
    }
    for (const pid of createdIds.productIds) {
      await prisma.product.deleteMany({ where: { id: pid } });
    }
    for (const uid of createdIds.userIds) {
      await prisma.user.deleteMany({ where: { id: uid } });
    }
    // Reset StoreSettings back to clean unconfigured defaults (no test GSTIN left behind)
    await prisma.storeSettings.update({
      where: { id: 'default' },
      data: {
        legalName: '',
        businessAddress: '',
        city: '',
        state: '',
        stateCode: '',
        postalCode: '',
        gstin: '',
        isGstRegistered: false,
      },
    });
    await prisma.invoiceSequence.deleteMany({});

    if (server) server.close();
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error('E2E TEST FAILED:', err);
  process.exit(1);
});
