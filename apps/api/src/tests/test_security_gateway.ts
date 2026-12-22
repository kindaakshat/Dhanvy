import assert from 'assert';
import * as crypto from 'crypto';
import { prisma } from '../db';
import { config } from '../config';
import { RazorpayService } from '../services/razorpay.service';
import { createRateLimiter } from '../middleware/rateLimit';

async function run() {
  console.log('===============================================================');
  console.log('       PHASE 4 & 5: SECURITY & GATEWAY TEST SUITE              ');
  console.log('===============================================================');

  // 1. Webhook HMAC-SHA256 Signature Verification
  const payload = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_123' } } } });
  const validSig = crypto
    .createHmac('sha256', config.razorpay.webhookSecret)
    .update(payload)
    .digest('hex');

  assert.strictEqual(RazorpayService.verifyWebhookSignature(payload, validSig), true);
  assert.strictEqual(RazorpayService.verifyWebhookSignature(payload, 'invalid_sig'), false);
  assert.strictEqual(RazorpayService.verifyWebhookSignature(payload, ''), false);
  console.log('✅ PASS [1/4] Webhook HMAC-SHA256 signature verification enforced');

  // 2. Webhook Replay Protection
  const eventId = `wh_test_replay_${Date.now()}`;
  await prisma.webhookEvent.create({
    data: { eventId, eventType: 'payment.captured', orderId: 'order_123', paymentId: 'pay_123' },
  });
  let replayBlocked = false;
  try {
    await prisma.webhookEvent.create({
      data: { eventId, eventType: 'payment.captured', orderId: 'order_123', paymentId: 'pay_123' },
    });
  } catch (err: any) {
    if (err?.code === 'P2002') replayBlocked = true;
  }
  assert.strictEqual(replayBlocked, true, 'Duplicate webhook eventId must be rejected by unique constraint');
  console.log('✅ PASS [2/4] Webhook replay protection enforced via unique eventId');

  // 3. Razorpay Simulation vs Test Mode Tagging
  assert.strictEqual(RazorpayService.hasLiveTestCredentials(), false);
  const simOrder = await RazorpayService.createTestOrder({
    amountPaise: 300000,
    receipt: `rcpt_${Date.now()}`,
  });
  assert.strictEqual(simOrder.mode, 'SIMULATED');
  assert(simOrder.orderId.startsWith('order_sim_'));
  console.log('✅ PASS [3/4] RazorpayService explicitly tags SIMULATED mode when live test keys absent');

  // 4. Rate Limiter
  const limiter = createRateLimiter({ windowMs: 60_000, maxRequests: 2, keyPrefix: 'test' });
  let blocked429 = false;
  for (let i = 0; i < 3; i++) {
    let status = 200;
    const req: any = { ip: '127.0.0.1', socket: { remoteAddress: '127.0.0.1' } };
    const res: any = {
      status(code: number) {
        status = code;
        return this;
      },
      json() {
        return this;
      },
    };
    limiter(req, res, () => {});
    if (status === 429) blocked429 = true;
  }
  assert.strictEqual(blocked429, true, 'Rate limiter must return 429 after maxRequests');
  console.log('✅ PASS [4/4] Rate limiter blocks excessive requests with 429');

  console.log('===============================================================');
  console.log(' ALL 4 PHASE 4 & 5 SECURITY & GATEWAY TESTS PASSED ');
  console.log('===============================================================');
  await prisma.$disconnect();
}

run().catch((err) => {
  console.error('❌ Security & gateway test failed:', err);
  process.exit(1);
});
