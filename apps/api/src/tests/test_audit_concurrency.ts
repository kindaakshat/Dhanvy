import assert from 'assert';
import { prisma } from '../db';
import { AuditService } from '../services/audit.service';

async function run() {
  console.log('===============================================================');
  console.log('       AUDIT SERVICE CONCURRENCY & INTEGRITY TEST SUITE        ');
  console.log('===============================================================');

  // Ensure clean AuditHead sync
  const chainBefore = await AuditService.verifyAuditChain();
  assert.strictEqual(chainBefore.isValid, true, `Initial chain must be valid: ${chainBefore.details}`);
  const startSeq = chainBefore.totalEvents;

  // 1. 5 simultaneous audit writes
  const batch5 = await Promise.all(
    Array.from({ length: 5 }).map((_, i) =>
      AuditService.recordEvent({
        eventType: 'CONCURRENT_TEST_5',
        actor: 'AuditConcurrencyTest',
        eventData: { batch: 5, index: i },
      })
    )
  );
  assert.strictEqual(batch5.length, 5);
  const seqs5 = batch5.map((e) => e.sequenceNumber).sort((a, b) => a - b);
  assert.strictEqual(new Set(seqs5).size, 5, 'All 5 sequenceNumbers must be unique');
  console.log(`✅ PASS [1/6] 5 simultaneous audit writes succeeded (${seqs5[0]}..${seqs5[4]})`);

  // 2. 50 simultaneous audit writes
  const batch50 = await Promise.all(
    Array.from({ length: 50 }).map((_, i) =>
      AuditService.recordEvent({
        eventType: 'CONCURRENT_TEST_50',
        actor: 'AuditConcurrencyTest',
        eventData: { batch: 50, index: i },
      })
    )
  );
  assert.strictEqual(batch50.length, 50);
  const seqs50 = batch50.map((e) => e.sequenceNumber).sort((a, b) => a - b);
  assert.strictEqual(new Set(seqs50).size, 50, 'All 50 sequenceNumbers must be unique');
  for (let i = 1; i < seqs50.length; i++) {
    assert.strictEqual(seqs50[i], seqs50[i - 1] + 1, 'Sequence numbers must be contiguous');
  }
  console.log(`✅ PASS [2/6] 50 simultaneous audit writes succeeded (${seqs50[0]}..${seqs50[49]})`);

  // 3. Valid hash-chain continuity
  const chainAfter = await AuditService.verifyAuditChain();
  assert.strictEqual(chainAfter.isValid, true, `Chain broken: ${chainAfter.details}`);
  assert.strictEqual(chainAfter.totalEvents, startSeq + 55);
  console.log(`✅ PASS [3/6] Hash-chain continuity verified across ${chainAfter.totalEvents} events`);

  // 4. Simulated database failure (no mockStore fallback)
  const origTx = prisma.$transaction.bind(prisma);
  (prisma as any).$transaction = async () => {
    throw new Error('ECONNREFUSED: Simulated DB outage');
  };
  let dbFailedProperly = false;
  try {
    await AuditService.recordEvent({
      eventType: 'DB_FAIL_TEST',
      actor: 'AuditConcurrencyTest',
    });
  } catch (err: any) {
    dbFailedProperly = err.message.includes('AUDIT_WRITE_FAILED');
  } finally {
    (prisma as any).$transaction = origTx;
  }
  assert.strictEqual(dbFailedProperly, true, 'DB failure must throw AUDIT_WRITE_FAILED without mockStore fallback');
  console.log('✅ PASS [4/6] Simulated DB failure throws AUDIT_WRITE_FAILED (no mockStore fallback)');

  // 5. Retry exhaustion
  (prisma as any).$transaction = async () => {
    const err: any = new Error('Serialization failure');
    err.code = 'P2034';
    throw err;
  };
  let retryExhausted = false;
  try {
    await AuditService.recordEvent(
      {
        eventType: 'RETRY_EXHAUSTION_TEST',
        actor: 'AuditConcurrencyTest',
      },
      { maxRetries: 3 }
    );
  } catch (err: any) {
    retryExhausted = err.message.includes('AUDIT_RETRY_EXHAUSTED');
  } finally {
    (prisma as any).$transaction = origTx;
  }
  assert.strictEqual(retryExhausted, true, 'Retry exhaustion must throw AUDIT_RETRY_EXHAUSTED');
  console.log('✅ PASS [5/6] Retry exhaustion throws AUDIT_RETRY_EXHAUSTED');

  // 6. Tamper detection
  const lastEv = await prisma.auditEvent.findFirst({ orderBy: { sequenceNumber: 'desc' } });
  assert(lastEv);
  await prisma.auditEvent.update({
    where: { id: lastEv.id },
    data: { eventData: JSON.stringify({ tampered: true }) },
  });
  const tamperedCheck = await AuditService.verifyAuditChain();
  assert.strictEqual(tamperedCheck.isValid, false);
  assert.strictEqual(tamperedCheck.brokenAtSequence, lastEv.sequenceNumber);
  // Restore original eventData
  await prisma.auditEvent.update({
    where: { id: lastEv.id },
    data: { eventData: lastEv.eventData },
  });
  console.log('✅ PASS [6/6] Tamper detection caught modified payload');

  console.log('===============================================================');
  console.log(' ALL 6 AUDIT CONCURRENCY & INTEGRITY TESTS PASSED ');
  console.log('===============================================================');
  await prisma.$disconnect();
}

run().catch((err) => {
  console.error('❌ Audit concurrency test failed:', err);
  process.exit(1);
});
