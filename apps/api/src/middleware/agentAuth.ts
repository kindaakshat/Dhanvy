import { Request, Response, NextFunction } from 'express';
import * as crypto from 'crypto';
import { prisma } from '../db';

declare global {
  namespace Express {
    interface Request {
      authenticatedAgent?: any;
    }
  }
}

export function generateAgentApiKey(): { apiKey: string; apiKeyHash: string; apiKeyPrefix: string } {
  const raw = crypto.randomBytes(32).toString('hex');
  const apiKey = `leo_ag_${raw}`;
  const apiKeyHash = hashAgentApiKey(apiKey);
  const apiKeyPrefix = apiKey.slice(0, 14);
  return { apiKey, apiKeyHash, apiKeyPrefix };
}

export function hashAgentApiKey(apiKey: string): string {
  return crypto.createHash('sha256').update(apiKey, 'utf8').digest('hex');
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function extractAgentApiKey(req: Request): string | null {
  const xApiKey = req.headers['x-agent-api-key'];
  if (typeof xApiKey === 'string' && xApiKey.trim()) {
    return xApiKey.trim();
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7).trim();
    if (token.startsWith('leo_ag_')) {
      return token;
    }
  }
  return null;
}

/**
 * Cryptographic Agent Authentication & Verification Middleware
 *
 * Strictly enforces fail-closed governance:
 * 1. Missing API key       -> 401 Unauthorized (AGENT_CREDENTIALS_REQUIRED)
 * 2. Invalid API key       -> 401 Unauthorized (INVALID_AGENT_CREDENTIALS)
 * 3. Impersonation attempt -> 403 Forbidden (AGENT_IMPERSONATION_BLOCKED)
 * 4. Suspended agent       -> 403 Forbidden (AGENT_SUSPENDED)
 * 5. Revoked agent         -> 403 Forbidden (AGENT_REVOKED)
 * 6. Database unavailable  -> 503 Service Unavailable (no mockStore fallback)
 */
export async function verifyAgentIdentity(req: Request, res: Response, next: NextFunction) {
  const apiKey = extractAgentApiKey(req);

  if (!apiKey) {
    return res.status(401).json({
      success: false,
      decision: 'DENY',
      error: {
        code: 'AGENT_CREDENTIALS_REQUIRED',
        message: 'Payment request rejected: Missing cryptographic agent API key (x-agent-api-key or Bearer leo_ag_...).',
      },
    });
  }

  const candidateHash = hashAgentApiKey(apiKey);

  let agent: any = null;
  try {
    agent = await prisma.agent.findUnique({
      where: { apiKeyHash: candidateHash },
      include: {
        capabilities: true,
        mandates: true,
      },
    });
  } catch (err: any) {
    return res.status(503).json({
      success: false,
      decision: 'DENY',
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'Authorization database unavailable. Failing closed.',
      },
    });
  }

  if (!agent || !agent.apiKeyHash || !constantTimeHexEqual(agent.apiKeyHash, candidateHash)) {
    return res.status(401).json({
      success: false,
      decision: 'DENY',
      error: {
        code: 'INVALID_AGENT_CREDENTIALS',
        message: 'Payment request rejected: Invalid agent API key.',
      },
    });
  }

  // Reject impersonation attempts if client supplied a mismatched agentId
  const claimedAgentId =
    (req.headers['x-agent-id'] as string) ||
    req.body?.agent_id ||
    req.body?.agentId ||
    (req.query?.agent_id as string) ||
    (req.query?.agentId as string);

  if (
    claimedAgentId &&
    typeof claimedAgentId === 'string' &&
    claimedAgentId.trim() !== '' &&
    claimedAgentId.trim() !== agent.id &&
    claimedAgentId.trim() !== agent.name
  ) {
    return res.status(403).json({
      success: false,
      decision: 'DENY',
      error: {
        code: 'AGENT_IMPERSONATION_BLOCKED',
        message: `Agent impersonation blocked: credentials belong to "${agent.id}", not "${claimedAgentId.trim()}".`,
      },
    });
  }

  if (agent.status === 'REVOKED') {
    return res.status(403).json({
      success: false,
      decision: 'DENY',
      error: {
        code: 'AGENT_REVOKED',
        message: `Payment request blocked: Agent "${agent.name || agent.id}" identity has been REVOKED.`,
      },
    });
  }

  if (agent.status === 'SUSPENDED') {
    return res.status(403).json({
      success: false,
      decision: 'DENY',
      error: {
        code: 'AGENT_SUSPENDED',
        message: `Payment request blocked: Agent "${agent.name || agent.id}" is SUSPENDED.`,
      },
    });
  }

  // Bind verified identity; never trust client-supplied agentId downstream
  req.authenticatedAgent = agent;
  if (req.body && typeof req.body === 'object') {
    req.body.agentId = agent.id;
    req.body.agent_id = agent.id;
  }

  next();
}
