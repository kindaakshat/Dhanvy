import { prisma } from '../db';

export interface BudgetReservationResult {
  reserved: boolean;
  reasonCode?: 'DAILY_BUDGET_EXCEEDED' | 'MANDATE_NOT_ACTIVE';
  remainingBudget?: number;
}

/**
 * Atomic, concurrency-safe daily budget enforcement.
 * Uses SQLite/PostgreSQL atomic conditional UPDATE (spentToday <= dailyLimit - amount)
 * so simultaneous requests can never overspend the mandate's dailyLimit.
 */
export class AtomicBudgetService {
  static async reserveDailyBudget(
    mandateId: string,
    amount: number,
    dailyLimit: number
  ): Promise<BudgetReservationResult> {
    if (amount <= 0) {
      return { reserved: false, reasonCode: 'DAILY_BUDGET_EXCEEDED' };
    }

    const maxAllowedSpentBefore = dailyLimit - amount;
    if (maxAllowedSpentBefore < 0) {
      return { reserved: false, reasonCode: 'DAILY_BUDGET_EXCEEDED', remainingBudget: 0 };
    }

    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.mandate.updateMany({
        where: {
          id: mandateId,
          status: 'ACTIVE',
          spentToday: { lte: maxAllowedSpentBefore },
        },
        data: {
          spentToday: { increment: amount },
        },
      });

      if (updated.count === 0) {
        const current = await tx.mandate.findUnique({
          where: { id: mandateId },
          select: { status: true, spentToday: true, dailyLimit: true },
        });
        if (!current || current.status !== 'ACTIVE') {
          return { reserved: false, reasonCode: 'MANDATE_NOT_ACTIVE' as const };
        }
        return {
          reserved: false,
          reasonCode: 'DAILY_BUDGET_EXCEEDED' as const,
          remainingBudget: Math.max(0, current.dailyLimit - current.spentToday),
        };
      }

      const after = await tx.mandate.findUnique({
        where: { id: mandateId },
        select: { spentToday: true, dailyLimit: true },
      });

      return {
        reserved: true,
        remainingBudget: after ? Math.max(0, after.dailyLimit - after.spentToday) : 0,
      };
    });

    return result;
  }

  static async releaseDailyBudget(mandateId: string, amount: number): Promise<void> {
    if (amount <= 0) return;
    await prisma.$transaction(async (tx) => {
      const current = await tx.mandate.findUnique({
        where: { id: mandateId },
        select: { spentToday: true },
      });
      if (!current) return;
      const nextSpent = Math.max(0, current.spentToday - amount);
      await tx.mandate.update({
        where: { id: mandateId },
        data: { spentToday: nextSpent },
      });
    });
  }
}
