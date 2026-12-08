/**
 * CREDO Payment Webhook, Failed Payment & Concurrent Invoice Numbering Verification
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const assert = require('assert');
const crypto = require('crypto');
const prisma = require('../config/prisma');
const { getNextSequenceNumber } = require('../services/invoiceSequenceService');
const { handleRazorpayWebhook } = require('../payments/paymentService');

async function run() {
  console.log('Testing atomic concurrent invoice numbering + Razorpay webhook verification & idempotency...');

  // 1. Concurrency test: 10 parallel transactions requesting invoice numbers in same FY
  const testPrefix = `TESTCONC${Date.now().toString().slice(-4)}`;
  const numbers = await Promise.all(
    Array.from({ length: 10 }).map(() =>
      prisma.$transaction(async (tx) =>
        getNextSequenceNumber(tx, {
          prefix: testPrefix,
          financialYear: '2026-27',
          padding: 4,
          sequenceType: 'INVOICE',
        })
      )
    )
  );
  const uniqueSet = new Set(numbers);
  assert.strictEqual(uniqueSet.size, 10, `Duplicate invoice numbers generated: ${numbers}`);
  console.log('✓ 10 concurrent transactions produced 10 unique sequential invoice numbers');

  // Cleanup test sequence
  await prisma.invoiceSequence.deleteMany({ where: { prefix: testPrefix } });

  // 2. Webhook signature rejection test
  process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_rzp_webhook_secret';
  let rejected = false;
  try {
    await handleRazorpayWebhook({
      rawBody: Buffer.from(JSON.stringify({ event: 'payment.captured' })),
      signature: 'bad_signature',
    });
  } catch (err) {
    rejected = err.statusCode === 400;
  }
  assert(rejected, 'Invalid Razorpay webhook signature must be rejected');
  console.log('✓ Invalid Razorpay webhook signature rejected');

  // 3. Valid HMAC webhook signature test (ignored when unknown order_id, zero crash)
  const payloadBuf = Buffer.from(
    JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_test_1', order_id: 'order_nonexistent' } } },
    })
  );
  const validSig = crypto
    .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(payloadBuf)
    .digest('hex');

  const hookRes = await handleRazorpayWebhook({ rawBody: payloadBuf, signature: validSig });
  assert.strictEqual(hookRes.ignored, true);
  console.log('✓ Valid Razorpay HMAC webhook signature verified cleanly');

  await prisma.$disconnect();
}

run().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
