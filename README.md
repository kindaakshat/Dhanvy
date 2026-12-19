# LEO — The Control Layer for Autonomous Payments

LEO is a deterministic policy enforcement and payment governance control plane for autonomous AI agents. AI agents can propose purchases, but LEO decides what they are actually allowed to pay for.

## Problem Statement

Existing payment gateways (Razorpay, Stripe) validate **payment instruments** and **merchant settlement**, not **agentic intent, mandate boundaries, or autonomous governance**. An AI agent with raw gateway credentials can overspend daily budgets, pay unauthorized merchants, fall victim to prompt injection in product descriptions, or trigger duplicate payments under concurrent retries.

LEO sits between AI agents and payment gateways as a **fail-closed, deterministic policy enforcement layer**.

## Architecture

```
┌─────────────────┐     ┌──────────────────────────────────────────┐     ┌─────────────────────┐
│   AI Agent      │     │           LEO Control Plane              │     │  Payment Gateway    │
│ (apps/agent)    │────▶│  1. Cryptographic Agent Auth (leo_ag_*)  │────▶│  Razorpay Test Mode │
│ Natural Lang -> │     │  2. Zod Schema & Rate Limiting           │     │  (or SIMULATED)     │
│ Structured Req  │     │  3. Idempotency (@unique) & CAS Audit    │     └──────────┬──────────┘
└─────────────────┘     │  4. Deterministic Policy Engine          │                │
                        │     (ALLOW / DENY / REQUIRE_APPROVAL)    │                │ Signed Webhook
┌─────────────────┐     │  5. Atomic Daily Budget (SQLite/PG)      │◀───────────────┘ (HMAC + Replay Guard)
│  Human Operator │────▶│  6. Human Approval Workflow              │
│  (apps/web)     │     │  7. Hash-Chained AuditEvent Ledger       │
└─────────────────┘     └──────────────────────────────────────────┘
```

## Database Schema (`apps/api/prisma/schema.prisma`)

- **`User` / `Session`**: Human operators, RBAC (`USER`, `ADMIN`), and session tokens.
- **`Agent` / `AgentCapability`**: Registered agents with SHA-256 hashed API keys (`apiKeyHash`, `apiKeyPrefix`), lifecycle `status` (`ACTIVE`, `SUSPENDED`, `REVOKED`), and trust score.
- **`Mandate`**: Versioned spending policies (`version`, `parentMandateId`, `isLatest`), `allowedMerchants`, `deniedMerchants`, `maxAmount`, `dailyLimit`, `spentToday`, `approvalThreshold`, `validFrom`, `validUntil`.
- **`Transaction`**: Payment ledger with `@unique(idempotencyKey)`, `mandateVersion`, `decisionId`, `auditEventId`, `razorpayOrderId`, `razorpayPaymentId`, and state machine `status`.
- **`AuditHead` / `AuditEvent`**: Singleton `AuditHead` for atomic Compare-And-Swap (CAS) sequence allocation and SHA-256 hash-chained `AuditEvent` records.
- **`WebhookEvent`**: `@unique(eventId)` for webhook replay protection.
- **`Approval` / `Dispute`**: Human-in-the-loop approval queue and dispute/reversal records.

## API Documentation

- `POST /api/agents` — Register an agent and receive its one-time cryptographic API key (`leo_ag_...`).
- `POST /api/authorize/v2` — Hardened deterministic policy evaluation (`verifyAgentIdentity` + `PolicyEngineService.evaluate`).
- `POST /api/authorize` — Legacy v1 authorization endpoint (preserved for simulator compatibility).
- `POST /api/webhooks/razorpay` — HMAC-SHA256 signed webhook handler with `WebhookEvent` replay protection.
- `GET /api/audit/verify` — Independent cryptographic hash-chain verification.
- `POST /api/demo/reset` — Resettable deterministic demo environment.

## Security Model

1. **Cryptographic Agent Identity**: Agents authenticate via `x-agent-api-key` or `Bearer leo_ag_...`. Keys are SHA-256 hashed and compared with `crypto.timingSafeEqual`. Client-supplied `agentId` mismatches are rejected with `403 AGENT_IMPERSONATION_BLOCKED`.
2. **Atomic Budget Enforcement**: `AtomicBudgetService.reserveDailyBudget` uses `prisma.$transaction` + conditional `updateMany` (`spentToday <= dailyLimit - amount`).
3. **Concurrent Idempotency**: Enforced via `@unique(idempotencyKey)` and `P2002` handling.
4. **Tamper-Evident Audit Log**: `AuditService.recordEvent` uses atomic CAS on `AuditHead` with bounded retries and zero `mockStore` fallback.
5. **Prompt Injection Defense**: `apps/agent/security.py` sanitizes untrusted product descriptions before Pydantic validation.
6. **Webhook Security**: HMAC-SHA256 signature verification enforced in all environments + `WebhookEvent` deduplication.

## Setup & Environment Variables

```bash
pnpm install
cd apps/api
cp .env.example .env
DATABASE_URL="file:./prisma/seed.sqlite" npx prisma db push
DATABASE_URL="file:./prisma/seed.sqlite" pnpm run seed
```

Key environment variables (`.env.example`):
- `PORT=3001`
- `DATABASE_URL="file:./prisma/seed.sqlite"`
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- `NEXT_PUBLIC_API_URL="http://localhost:3001"`

## Running Tests

```bash
cd apps/api
DATABASE_URL="file:./prisma/seed.sqlite" pnpm run test:audit
DATABASE_URL="file:./prisma/seed.sqlite" npx tsx src/tests/test_core_v2.ts
DATABASE_URL="file:./prisma/test_audit.sqlite" npx tsx src/tests/test_audit_concurrency.ts
DATABASE_URL="file:./prisma/test_audit.sqlite" npx tsx src/tests/test_security_gateway.ts
```

## Known Limitations & Roadmap

- **SQLite Single-Writer**: Under high concurrency, SQLite serializes writes; production deployments should use PostgreSQL (`schema.postgresql.prisma`).
- **Legacy v1 Endpoint**: `POST /api/authorize` remains for backward compatibility with the existing simulator UI; new integrations should use `POST /api/authorize/v2`.
- **Future Roadmap**: Multi-currency FX limits, rolling 24h window budgets, and full PostgreSQL deployment automation.
