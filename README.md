# LEO

**The control layer for autonomous payments.**

AI agents can propose purchases, but they shouldn't hold unrestricted payment credentials. LEO sits between AI agents and payment gateways to enforce identity, spending limits, merchant rules, duplicate protection, and human approvals before any money moves.

---

## How It Works

1. **Agent Request** — An agent authenticates with an API key (`leo_ag_...`) and submits a structured payment request with an `idempotencyKey`.
2. **Policy Evaluation** — LEO's deterministic engine (`PolicyEngineService`) checks:
   - Is the agent active and verified?
   - Is the linked mandate active and within its validity window?
   - Is the merchant on the allowlist (and not on the denylist)?
   - Does the amount fit within the per-transaction limit and atomic daily budget?
   - Does the amount require human approval?
3. **Decision** — Returns `ALLOW`, `DENY`, or `REQUIRE_APPROVAL` with an explicit reason code (`POLICY_ALLOWED`, `MERCHANT_NOT_ALLOWED`, `TRANSACTION_LIMIT_EXCEEDED`, `DAILY_BUDGET_EXCEEDED`, `APPROVAL_REQUIRED`, `DUPLICATE_REQUEST`, etc.).
4. **Execution & Audit** — Approved requests proceed to Razorpay (Test Mode when configured, or explicit `SIMULATED` mode). Every decision is appended to a SHA-256 hash-chained `AuditEvent` ledger.

---

## Repo Structure

```text
apps/
  api/     Express + TypeScript + Prisma (SQLite/PostgreSQL) control plane
  web/     Next.js 16 + React 19 + Tailwind CSS v4 operator dashboard
  agent/   Python procurement agent with Pydantic validation & prompt-injection guard
packages/
  shared/  Shared TypeScript types
  config/  Shared workspace config
```

---

## Key Security Guarantees

- **Cryptographic Agent Auth**: Agents authenticate via `x-agent-api-key` or `Bearer leo_ag_...`. Only SHA-256 hashes are stored; comparisons use `crypto.timingSafeEqual`. Client-supplied `agentId` mismatches are rejected (`403 AGENT_IMPERSONATION_BLOCKED`).
- **Concurrency-Safe Daily Budgets**: `AtomicBudgetService` reserves daily spend inside a database transaction (`spentToday <= dailyLimit - amount`), preventing parallel requests from overspending.
- **Idempotency**: Enforced via `@unique(idempotencyKey)` on `Transaction`. Concurrent duplicate requests return the original decision without creating a second payment.
- **Versioned Mandates**: Updating a mandate creates a new version (`version + 1`) and marks the prior one `SUPERSEDED`, preserving historical policy records.
- **Tamper-Evident Audit Log**: `AuditService` uses a singleton `AuditHead` with atomic compare-and-swap (CAS) and bounded retries to maintain a contiguous SHA-256 hash chain with zero silent fallbacks.
- **Webhook Verification & Replay Protection**: Razorpay webhooks require valid HMAC-SHA256 signatures in all environments and deduplicate `eventId` via `WebhookEvent`.

---

## Local Setup

### 1. Install dependencies
```bash
pnpm install
```

### 2. Configure and start the API (`apps/api`)
```bash
cd apps/api
cp .env.example .env
DATABASE_URL="file:./prisma/seed.sqlite" npx prisma db push
DATABASE_URL="file:./prisma/seed.sqlite" pnpm run seed
pnpm run dev
```

### 3. Start the Dashboard (`apps/web`)
```bash
cd apps/web
cp .env.example .env
pnpm run dev
```

Open `http://localhost:3000`.

---

## Environment Variables

| Variable | Where | Purpose |
| :--- | :--- | :--- |
| `PORT` | `apps/api` | API server port (default `3001`) |
| `DATABASE_URL` | `apps/api` | Prisma DB URL (e.g. `file:./prisma/seed.sqlite`) |
| `RAZORPAY_KEY_ID` | `apps/api` | Razorpay Test Mode key ID (optional; uses `SIMULATED` if unset) |
| `RAZORPAY_KEY_SECRET` | `apps/api` | Razorpay Test Mode secret |
| `RAZORPAY_WEBHOOK_SECRET` | `apps/api` | Secret for HMAC-SHA256 webhook verification |
| `GOOGLE_CLIENT_ID` | `apps/api` | Google OAuth client ID (optional, for `/login`) |
| `GOOGLE_CLIENT_SECRET` | `apps/api` | Google OAuth client secret |
| `FRONTEND_URL` | `apps/api` | Allowed frontend redirect URL for OAuth |
| `API_URL` | `apps/api` | Public API URL for OAuth callback |
| `NEXT_PUBLIC_API_URL` | `apps/web` | Backend API URL for the Next.js frontend |

---

## Running Tests

```bash
cd apps/api

# 20-point production readiness check
DATABASE_URL="file:./prisma/seed.sqlite" pnpm run test:audit

# Agent auth, impersonation, mandate versioning, concurrent budget & idempotency
DATABASE_URL="file:./prisma/seed.sqlite" npx tsx src/tests/test_core_v2.ts

# 5-way & 50-way concurrent audit chain writes, failure & tamper detection
DATABASE_URL="file:./prisma/test_audit.sqlite" npx tsx src/tests/test_audit_concurrency.ts

# Webhook HMAC, replay protection, simulated gateway & rate limiting
DATABASE_URL="file:./prisma/test_audit.sqlite" npx tsx src/tests/test_security_gateway.ts
```

---

## Limitations

- **SQLite in development**: Concurrent writes serialize on SQLite's file lock. Use PostgreSQL (`apps/api/prisma/schema.postgresql.prisma`) for production deployments.
- **Legacy v1 endpoint**: `POST /api/authorize` is kept for backward compatibility with older scripts; new integrations should use `POST /api/authorize/v2`.
