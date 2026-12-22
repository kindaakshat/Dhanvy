import * as crypto from 'crypto';
import { config } from '../config';

export interface RazorpayOrderResult {
  orderId: string;
  amount: number; // in paise
  currency: string;
  receipt: string;
  status: 'created';
  mode: 'RAZORPAY_TEST_MODE' | 'SIMULATED';
  createdAt: number;
}

export class RazorpayService {
  static hasLiveTestCredentials(): boolean {
    const { keyId, keySecret } = config.razorpay;
    return (
      Boolean(keyId && keySecret) &&
      keyId !== 'rzp_test_TrustLayerDemo123' &&
      keySecret !== 'test_secret_demo_key'
    );
  }

  /**
   * Creates a Razorpay Test Mode Order for APPROVED transactions only.
   * Calls Razorpay's Test Mode API when real test credentials are configured;
   * otherwise explicitly returns mode: 'SIMULATED'.
   */
  static async createTestOrder(params: {
    amountPaise: number;
    currency?: string;
    receipt: string;
    notes?: Record<string, string>;
  }): Promise<RazorpayOrderResult> {
    const currency = params.currency || 'INR';

    if (this.hasLiveTestCredentials()) {
      const auth = Buffer.from(`${config.razorpay.keyId}:${config.razorpay.keySecret}`).toString('base64');
      const response = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: params.amountPaise,
          currency,
          receipt: params.receipt,
          notes: params.notes || {},
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`RAZORPAY_GATEWAY_ERROR (${response.status}): ${errText}`);
      }

      const data: any = await response.json();
      return {
        orderId: data.id,
        amount: data.amount,
        currency: data.currency,
        receipt: data.receipt,
        status: 'created',
        mode: 'RAZORPAY_TEST_MODE',
        createdAt: data.created_at || Math.floor(Date.now() / 1000),
      };
    }

    const randomSuffix = crypto.randomBytes(6).toString('hex').toUpperCase();
    return {
      orderId: `order_sim_${randomSuffix}`,
      amount: params.amountPaise,
      currency,
      receipt: params.receipt,
      status: 'created',
      mode: 'SIMULATED',
      createdAt: Math.floor(Date.now() / 1000),
    };
  }

  /**
   * Verifies incoming webhook signature from Razorpay using constant-time comparison.
   */
  static verifyWebhookSignature(payload: string, signature: string, secret?: string): boolean {
    const webhookSecret = secret || config.razorpay.webhookSecret;
    if (!webhookSecret || !signature) return false;

    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(payload)
      .digest('hex');

    const expectedBuf = Buffer.from(expectedSignature, 'utf8');
    const actualBuf = Buffer.from(signature, 'utf8');
    if (expectedBuf.length !== actualBuf.length) return false;

    return crypto.timingSafeEqual(expectedBuf, actualBuf);
  }
}
