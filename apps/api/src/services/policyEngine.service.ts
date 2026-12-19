import * as crypto from 'crypto';
import { prisma } from '../db';
import { AtomicBudgetService } from './atomicBudget.service';
import { AuditService } from './audit.service';

export type PolicyOutcome = 'ALLOW' | 'DENY' | 'REQUIRE_APPROVAL';

export type PolicyReasonCode =
  | 'POLICY_ALLOWED'
  | 'TRANSACTION_LIMIT_EXCEEDED'
  | 'DAILY_BUDGET_EXCEEDED'
  | 'MERCHANT_NOT_ALLOWED'
  | 'INVALID_AGENT'
  | 'EXPIRED_MANDATE'
  | 'DUPLICATE_REQUEST'
  | 'APPROVAL_REQUIRED';

export interface PolicyEvaluationInput {
  idempotencyKey: string;
  agentId: string;
  mandateId: string;
  merchant: string;
  category?: string;
  product: string;
  amount: number; // in paise
  currency?: string;
}

export interface PolicyDecision {
  decisionId: string;
  agentId: string;
  mandateId: string;
  mandateVersion: number | null;
  transactionId: string;
  amount: number;
  currency: string;
  merchant: string;
  decision: PolicyOutcome;
  reasonCode: PolicyReasonCode;
  explanation: string;
  evaluatedAt: string;
  idempotencyKey: string;
  auditEventId: string | null;
  isDuplicate: boolean;
}

function parseList(raw: string | null | undefined, fallback?: string | null): string[] {
  const items: string[] = [];
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        items.push(...parsed.map((v) => String(v).trim().toLowerCase()).filter(Boolean));
      }
    } catch {
      items.push(
        ...raw
          .split(',')
          .map((v) => v.trim().toLowerCase())
          .filter(Boolean)
      );
    }
  }
  if (items.length === 0 && fallback) {
    items.push(
      ...fallback
        .split(',')
        .map((v) => v.trim().toLowerCase())
        .filter(Boolean)
    );
  }
  return items;
}

export class PolicyEngineService {
  /**
   * Deterministic, concurrency-safe policy evaluation.
   * No LLM involvement. No mockStore fallback.
   */
  static async evaluate(input: PolicyEvaluationInput): Promise<PolicyDecision> {
    const decisionId = `dec_${crypto.randomUUID()}`;
    const evaluatedAt = new Date().toISOString();
    const currency = (input.currency || 'INR').toUpperCase();

    // 1. Check existing idempotency key first
    const existingTx = await prisma.transaction.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
    });

    if (existingTx) {
      return this.formatExistingTransaction(existingTx, input.idempotencyKey);
    }

    // 2. Validate Agent
    const agent = await prisma.agent.findUnique({
      where: { id: input.agentId },
    });

    if (!agent || agent.status !== 'ACTIVE') {
      return this.persistAndReturn({
        decisionId,
        evaluatedAt,
        input,
        currency,
        mandateVersion: null,
        decision: 'DENY',
        reasonCode: 'INVALID_AGENT',
        explanation: !agent
          ? `Agent "${input.agentId}" does not exist.`
          : `Agent "${agent.name}" is ${agent.status} and cannot initiate payments.`,
      });
    }

    // 3. Validate Mandate
    const mandate = await prisma.mandate.findUnique({
      where: { id: input.mandateId },
    });

    const now = new Date();
    if (
      !mandate ||
      mandate.agentId !== agent.id ||
      mandate.status !== 'ACTIVE' ||
      mandate.validFrom > now ||
      mandate.validUntil < now
    ) {
      return this.persistAndReturn({
        decisionId,
        evaluatedAt,
        input,
        currency,
        mandateVersion: mandate?.version ?? null,
        decision: 'DENY',
        reasonCode: 'EXPIRED_MANDATE',
        explanation: !mandate
          ? `Mandate "${input.mandateId}" not found.`
          : mandate.agentId !== agent.id
          ? `Mandate "${mandate.id}" does not belong to agent "${agent.id}".`
          : `Mandate "${mandate.id}" (v${mandate.version}) is ${mandate.status} or outside its validity window.`,
      });
    }

    // 4. Merchant Denylist & Allowlist
    const merchantNorm = input.merchant.trim().toLowerCase();
    const denied = parseList(mandate.deniedMerchants);
    if (denied.includes(merchantNorm)) {
      return this.persistAndReturn({
        decisionId,
        evaluatedAt,
        input,
        currency,
        mandateVersion: mandate.version,
        decision: 'DENY',
        reasonCode: 'MERCHANT_NOT_ALLOWED',
        explanation: `Merchant "${input.merchant}" is explicitly denied by mandate "${mandate.id}" (v${mandate.version}).`,
      });
    }

    const allowed = parseList(mandate.allowedMerchants, mandate.merchant);
    if (allowed.length > 0 && !allowed.includes('*') && !allowed.includes(merchantNorm)) {
      return this.persistAndReturn({
        decisionId,
        evaluatedAt,
        input,
        currency,
        mandateVersion: mandate.version,
        decision: 'DENY',
        reasonCode: 'MERCHANT_NOT_ALLOWED',
        explanation: `Merchant "${input.merchant}" is not in the mandate allowlist [${allowed.join(', ')}].`,
      });
    }

    // 5. Per-transaction limit
    if (input.amount > mandate.maxAmount) {
      return this.persistAndReturn({
        decisionId,
        evaluatedAt,
        input,
        currency,
        mandateVersion: mandate.version,
        decision: 'DENY',
        reasonCode: 'TRANSACTION_LIMIT_EXCEEDED',
        explanation: `Requested amount ${input.amount} paise exceeds per-transaction limit of ${mandate.maxAmount} paise.`,
      });
    }

    // 6. Human approval threshold
    if (mandate.approvalThreshold != null && input.amount > mandate.approvalThreshold) {
      return this.persistAndReturn({
        decisionId,
        evaluatedAt,
        input,
        currency,
        mandateVersion: mandate.version,
        decision: 'REQUIRE_APPROVAL',
        reasonCode: 'APPROVAL_REQUIRED',
        explanation: `Requested amount ${input.amount} paise exceeds human approval threshold of ${mandate.approvalThreshold} paise.`,
      });
    }

    // 7. Atomic Daily Budget Reservation
    const budget = await AtomicBudgetService.reserveDailyBudget(
      mandate.id,
      input.amount,
      mandate.dailyLimit
    );

    if (!budget.reserved) {
      return this.persistAndReturn({
        decisionId,
        evaluatedAt,
        input,
        currency,
        mandateVersion: mandate.version,
        decision: 'DENY',
        reasonCode: 'DAILY_BUDGET_EXCEEDED',
        explanation: `Requested amount ${input.amount} paise exceeds remaining daily budget (${budget.remainingBudget ?? 0} paise remaining of ${mandate.dailyLimit} paise).`,
      });
    }

    // 8. All checks passed -> ALLOW
    return this.persistAndReturn({
      decisionId,
      evaluatedAt,
      input,
      currency,
      mandateVersion: mandate.version,
      decision: 'ALLOW',
      reasonCode: 'POLICY_ALLOWED',
      explanation: `Authorized under mandate "${mandate.id}" (v${mandate.version}). Remaining daily budget: ${budget.remainingBudget} paise.`,
      budgetReserved: true,
    });
  }

  private static async persistAndReturn(params: {
    decisionId: string;
    evaluatedAt: string;
    input: PolicyEvaluationInput;
    currency: string;
    mandateVersion: number | null;
    decision: PolicyOutcome;
    reasonCode: PolicyReasonCode;
    explanation: string;
    budgetReserved?: boolean;
  }): Promise<PolicyDecision> {
    const dbDecision =
      params.decision === 'ALLOW'
        ? 'APPROVED'
        : params.decision === 'REQUIRE_APPROVAL'
        ? 'REVIEW'
        : 'BLOCKED';
    const dbStatus =
      params.decision === 'ALLOW'
        ? 'AUTHORIZED'
        : params.decision === 'REQUIRE_APPROVAL'
        ? 'PENDING_HUMAN_APPROVAL'
        : 'BLOCKED';

    let txRecord: any;
    try {
      txRecord = await prisma.transaction.create({
        data: {
          idempotencyKey: params.input.idempotencyKey,
          agentId: params.input.agentId,
          mandateId: params.input.mandateId,
          mandateVersion: params.mandateVersion,
          decisionId: params.decisionId,
          merchant: params.input.merchant,
          category: params.input.category || 'General',
          product: params.input.product,
          amount: params.input.amount,
          currency: params.currency,
          decision: dbDecision,
          riskScore: params.decision === 'ALLOW' ? 10 : params.decision === 'REQUIRE_APPROVAL' ? 55 : 90,
          riskReasons: JSON.stringify([params.explanation]),
          decisionReasons: JSON.stringify([params.reasonCode]),
          status: dbStatus,
        },
      });
    } catch (err: any) {
      // Concurrent duplicate request hit @unique(idempotencyKey)
      if (err?.code === 'P2002') {
        if (params.budgetReserved) {
          await AtomicBudgetService.releaseDailyBudget(params.input.mandateId, params.input.amount);
        }
        const existing = await prisma.transaction.findUnique({
          where: { idempotencyKey: params.input.idempotencyKey },
        });
        if (existing) {
          return this.formatExistingTransaction(existing, params.input.idempotencyKey);
        }
      }
      throw err;
    }

    const audit = await AuditService.recordEvent({
      eventType: `POLICY_${params.decision}`,
      actor: 'PolicyEngineService',
      agentId: params.input.agentId,
      transactionId: txRecord.id,
      action: params.decision,
      reason: params.explanation,
      eventData: {
        decisionId: params.decisionId,
        reasonCode: params.reasonCode,
        mandateId: params.input.mandateId,
        mandateVersion: params.mandateVersion,
        amount: params.input.amount,
        merchant: params.input.merchant,
      },
    });

    await prisma.transaction.update({
      where: { id: txRecord.id },
      data: { auditEventId: audit?.id ?? null },
    });

    return {
      decisionId: params.decisionId,
      agentId: params.input.agentId,
      mandateId: params.input.mandateId,
      mandateVersion: params.mandateVersion,
      transactionId: txRecord.id,
      amount: params.input.amount,
      currency: params.currency,
      merchant: params.input.merchant,
      decision: params.decision,
      reasonCode: params.reasonCode,
      explanation: params.explanation,
      evaluatedAt: params.evaluatedAt,
      idempotencyKey: params.input.idempotencyKey,
      auditEventId: audit?.id ?? null,
      isDuplicate: false,
    };
  }

  private static formatExistingTransaction(existing: any, idempotencyKey: string): PolicyDecision {
    const outcome: PolicyOutcome =
      existing.decision === 'APPROVED'
        ? 'ALLOW'
        : existing.decision === 'REVIEW'
        ? 'REQUIRE_APPROVAL'
        : 'DENY';

    return {
      decisionId: existing.decisionId || `dec_existing_${existing.id}`,
      agentId: existing.agentId,
      mandateId: existing.mandateId || '',
      mandateVersion: existing.mandateVersion ?? null,
      transactionId: existing.id,
      amount: existing.amount,
      currency: existing.currency,
      merchant: existing.merchant,
      decision: outcome,
      reasonCode: 'DUPLICATE_REQUEST',
      explanation: `Duplicate idempotencyKey "${idempotencyKey}" detected. Returning canonical transaction ${existing.id} (${outcome}).`,
      evaluatedAt: existing.createdAt?.toISOString?.() || new Date().toISOString(),
      idempotencyKey,
      auditEventId: existing.auditEventId ?? null,
      isDuplicate: true,
    };
  }
}
