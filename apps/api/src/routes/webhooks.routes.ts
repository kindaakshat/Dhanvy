import { Router, Request, Response, NextFunction } from 'express';
import * as crypto from 'crypto';
import { prisma } from '../db';
import { RazorpayService } from '../services/razorpay.service';
import { AuditService } from '../services/audit.service';
import { TrustService } from '../services/trust.service';

const router = Router();

router.post('/razorpay', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const signature = (req.headers['x-razorpay-signature'] as string) || '';
    const rawBody = JSON.stringify(req.body);

    // Always enforce HMAC-SHA256 signature verification in all environments
    const isValidSignature = RazorpayService.verifyWebhookSignature(rawBody, signature);
    if (!isValidSignature) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_WEBHOOK_SIGNATURE',
          message: 'Razorpay webhook signature verification failed.',
        },
      });
    }

    const event = req.body.event;
    const payload = req.body.payload;
    const headerEventId = req.headers['x-razorpay-event-id'] as string | undefined;
    const eventId =
      headerEventId?.trim() ||
      req.body.event_id ||
      `wh_${crypto.createHash('sha256').update(rawBody).digest('hex')}`;

    const orderId = payload?.payment?.entity?.order_id || payload?.order?.entity?.id || null;
    const paymentId = payload?.payment?.entity?.id || null;

    // Replay protection via unique WebhookEvent.eventId
    try {
      await prisma.webhookEvent.create({
        data: {
          eventId,
          eventType: event || 'unknown',
          orderId,
          paymentId,
        },
      });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        return res.status(200).json({
          status: 'ok',
          received: true,
          replay: true,
          duplicatePrevented: true,
          eventId,
        });
      }
      throw err;
    }

    if (event === 'payment.captured' || event === 'order.paid') {
      if (orderId) {
        const tx = await prisma.transaction.findFirst({
          where: { razorpayOrderId: orderId },
        });

        if (tx && tx.razorpayStatus !== 'paid' && tx.status !== 'SUCCESS') {
          await prisma.transaction.update({
            where: { id: tx.id },
            data: {
              razorpayPaymentId: paymentId || `pay_${Date.now()}`,
              razorpayStatus: 'paid',
              status: 'SUCCESS',
            },
          });

          await AuditService.recordEvent({
            eventType: 'PAYMENT_COMPLETED',
            actor: 'Razorpay Webhook Rail',
            agentId: tx.agentId,
            transactionId: tx.id,
            eventData: {
              eventId,
              orderId,
              paymentId,
              status: 'CAPTURED',
            },
          });

          await TrustService.adjustTrust({
            agentId: tx.agentId,
            reason: 'SUCCESS',
            transactionId: tx.id,
          });
        }
      }
    } else if (event === 'payment.failed') {
      if (orderId) {
        const tx = await prisma.transaction.findFirst({
          where: { razorpayOrderId: orderId },
        });
        if (tx && tx.razorpayStatus !== 'failed' && tx.status !== 'FAILED') {
          await prisma.transaction.update({
            where: { id: tx.id },
            data: {
              razorpayStatus: 'failed',
              status: 'FAILED',
            },
          });

          await AuditService.recordEvent({
            eventType: 'PAYMENT_FAILED',
            actor: 'Razorpay Webhook Rail',
            agentId: tx.agentId,
            transactionId: tx.id,
            eventData: {
              eventId,
              orderId,
              reason: payload?.payment?.entity?.error_description,
            },
          });
        }
      }
    }

    res.json({ status: 'ok', received: true, replay: false, eventId });
  } catch (err) {
    next(err);
  }
});

export default router;
