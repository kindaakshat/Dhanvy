import assert from 'assert';
import { prisma } from '../db';
import { generateAgentApiKey, verifyAgentIdentity } from '../middleware/agentAuth';
import { MandateService } from '../services/mandate.service';
import { PolicyEngineService } from '../services/policyEngine.service';

async function mockExpressCall(
  apiKey: string | undefined,
  body: Record<string, any>
): Promise<{ statusCode: number; payload: any; nextCalled: boolean; authenticatedAgentId?: string }> {
  let statusCode = 200;
  let payload: any = null;
  let nextCalled = false;

  const req: any = {
    headers: apiKey ? { 'x-agent-api-key': apiKey } : {},
    body: { ...body },
    query: {},
  };
  const res: any = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(data: any) {
      payload = data;
      return this;
    },
  };

  await verifyAgentIdentity(req, res, () => {
    nextCalled = true;
  });

  return {
    statusCode,
    payload,
    nextCalled,
    authenticatedAgentId: req.authenticatedAgent?.id,
  };
}

async function run() {
  console.log('===============================================================');
  console.log('       LEO CORE AUTHORIZATION ENGINE v2 — TEST SUITE           ');
  console.log('===============================================================');

  const owner = await prisma.user.findFirst();
  assert(owner, 'Seeded owner user must exist');

  // Setup two test agents with cryptographic API keys
  const credA = generateAgentApiKey();
  const credB = generateAgentApiKey();
  const suffix = Date.now();

  const agentA = await prisma.agent.create({
    data: {
      name: `CoreV2AgentA_${suffix}`,
      ownerId: owner.id,
      status: 'ACTIVE',
      apiKeyHash: credA.apiKeyHash,
      apiKeyPrefix: credA.apiKeyPrefix,
    },
  });

  const agentB = await prisma.agent.create({
    data: {
      name: `CoreV2AgentB_${suffix}`,
      ownerId: owner.id,
      status: 'ACTIVE',
      apiKeyHash: credB.apiKeyHash,
      apiKeyPrefix: credB.apiKeyPrefix,
    },
  });

  // 1. Cryptographic Agent Authentication
  const noKey = await mockExpressCall(undefined, { agentId: agentA.id });
  assert.strictEqual(noKey.statusCode, 401);
  assert.strictEqual(noKey.payload.error.code, 'AGENT_CREDENTIALS_REQUIRED');
  assert.strictEqual(noKey.nextCalled, false);
  console.log('✅ PASS [1/6] Missing agent API key rejected (401)');

  const badKey = await mockExpressCall('leo_ag_invalid_key_0000', { agentId: agentA.id });
  assert.strictEqual(badKey.statusCode, 401);
  assert.strictEqual(badKey.payload.error.code, 'INVALID_AGENT_CREDENTIALS');
  assert.strictEqual(badKey.nextCalled, false);
  console.log('✅ PASS [2/6] Invalid agent API key rejected (401)');

  const impersonate = await mockExpressCall(credA.apiKey, { agentId: agentB.id });
  assert.strictEqual(impersonate.statusCode, 403);
  assert.strictEqual(impersonate.payload.error.code, 'AGENT_IMPERSONATION_BLOCKED');
  assert.strictEqual(impersonate.nextCalled, false);
  console.log('✅ PASS [3/6] Agent impersonation attempt blocked (403)');

  const validAuth = await mockExpressCall(credA.apiKey, {});
  assert.strictEqual(validAuth.nextCalled, true);
  assert.strictEqual(validAuth.authenticatedAgentId, agentA.id);
  console.log('✅ PASS [4/6] Valid cryptographic API key binds verified agent identity');

  // 2. Mandate Versioning
  const now = new Date();
  const validUntil = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const mandateV1 = await prisma.mandate.create({
    data: {
      agentId: agentA.id,
      userId: owner.id,
      name: 'CoreV2 Mandate',
      merchant: 'ExampleMart',
      allowedMerchants: JSON.stringify(['ExampleMart', 'Amazon']),
      deniedMerchants: JSON.stringify(['RogueMart']),
      category: 'Office Supplies',
      maxAmount: 500000, // ₹5,000
      dailyLimit: 1000000, // ₹10,000
      approvalThreshold: 400000, // > ₹4,000 requires approval
      validFrom: now,
      validUntil,
      status: 'ACTIVE',
      version: 1,
      isLatest: true,
    },
  });

  const mandateV2 = await MandateService.updateMandateVersion(mandateV1.id, {
    maxAmount: 1000000,
  });
  const versions = await MandateService.getMandateVersions(mandateV2.id);
  assert.strictEqual(versions.length, 2);
  assert.strictEqual(versions[0].version, 1);
  assert.strictEqual(versions[0].isLatest, false);
  assert.strictEqual(versions[0].maxAmount, 500000);
  assert.strictEqual(versions[1].version, 2);
  assert.strictEqual(versions[1].isLatest, true);
  assert.strictEqual(versions[1].maxAmount, 1000000);
  console.log('✅ PASS [5/6] Mandate versioning preserves historical v1 and creates v2');

  // 3. Policy Reason Codes (Merchant Denylist, Allowlist, Limit, Approval, Allow)
  const deniedMerchant = await PolicyEngineService.evaluate({
    idempotencyKey: `v2_denied_${suffix}`,
    agentId: agentA.id,
    mandateId: mandateV2.id,
    merchant: 'RogueMart',
    product: 'Laptop',
    amount: 100000,
  });
  assert.strictEqual(deniedMerchant.decision, 'DENY');
  assert.strictEqual(deniedMerchant.reasonCode, 'MERCHANT_NOT_ALLOWED');
  assert(deniedMerchant.auditEventId, 'Decision must reference auditEventId');

  const approvalReq = await PolicyEngineService.evaluate({
    idempotencyKey: `v2_appr_${suffix}`,
    agentId: agentA.id,
    mandateId: mandateV2.id,
    merchant: 'ExampleMart',
    product: 'Monitor',
    amount: 450000,
  });
  assert.strictEqual(approvalReq.decision, 'REQUIRE_APPROVAL');
  assert.strictEqual(approvalReq.reasonCode, 'APPROVAL_REQUIRED');
  assert.strictEqual(approvalReq.mandateVersion, 2);

  // 4. Concurrent Idempotency (5 simultaneous identical requests)
  const dupKey = `v2_concurrent_idemp_${suffix}`;
  const idempResults = await Promise.all(
    Array.from({ length: 5 }).map(() =>
      PolicyEngineService.evaluate({
        idempotencyKey: dupKey,
        agentId: agentA.id,
        mandateId: mandateV2.id,
        merchant: 'ExampleMart',
        product: 'Keyboard',
        amount: 200000, // ₹2,000
      })
    )
  );
  const nonDupCount = idempResults.filter((r) => !r.isDuplicate).length;
  const dupTxRows = await prisma.transaction.count({ where: { idempotencyKey: dupKey } });
  assert.strictEqual(dupTxRows, 1, 'Only 1 transaction row may exist for concurrent duplicate keys');
  assert.strictEqual(nonDupCount, 1, 'Exactly 1 request should be non-duplicate');

  // 5. Concurrent Budget Enforcement (remaining budget is ₹8,000; 5 simultaneous ₹3,000 requests)
  const budgetResults = await Promise.all(
    Array.from({ length: 5 }).map((_, i) =>
      PolicyEngineService.evaluate({
        idempotencyKey: `v2_budget_${suffix}_${i}`,
        agentId: agentA.id,
        mandateId: mandateV2.id,
        merchant: 'ExampleMart',
        product: `Chair_${i}`,
        amount: 300000, // ₹3,000
      })
    )
  );
  const allowedCount = budgetResults.filter((r) => r.decision === 'ALLOW').length;
  const budgetDeniedCount = budgetResults.filter(
    (r) => r.decision === 'DENY' && r.reasonCode === 'DAILY_BUDGET_EXCEEDED'
  ).length;
  const finalMandate = await prisma.mandate.findUnique({ where: { id: mandateV2.id } });
  assert.strictEqual(allowedCount, 2, 'Only 2 x ₹3,000 can fit in remaining ₹8,000');
  assert.strictEqual(budgetDeniedCount, 3, '3 requests must be denied with DAILY_BUDGET_EXCEEDED');
  assert(
    finalMandate && finalMandate.spentToday <= finalMandate.dailyLimit,
    `spentToday (${finalMandate?.spentToday}) must never exceed dailyLimit (${finalMandate?.dailyLimit})`
  );
  console.log('✅ PASS [6/6] Concurrent idempotency, atomic budget, merchant rules & reason codes verified');

  console.log('===============================================================');
  console.log(' ALL 6 CORE v2 TEST SUITES PASSED ');
  console.log('===============================================================');
  await prisma.$disconnect();
}

run().catch((err) => {
  console.error('❌ Core v2 test suite failed:', err);
  process.exit(1);
});
