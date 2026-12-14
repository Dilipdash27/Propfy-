// src/lib/payments/razorpay.ts
import crypto from 'crypto';
import {
  CreateOrderInput,
  CreateOrderResult,
  PaymentGateway,
  RefundInput,
  RefundResult,
  VerifyPaymentInput,
} from './gateway';

export interface RazorpayConfig {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
}

export class RazorpayGateway implements PaymentGateway {
  public readonly provider = 'razorpay' as const;

  constructor(private readonly config: RazorpayConfig) {}

  async createOrder(input: CreateOrderInput): Promise<CreateOrderResult> {
    if (!this.config.keyId || !this.config.keySecret) {
      throw new Error('Razorpay credentials are not configured');
    }

    const auth = Buffer.from(`${this.config.keyId}:${this.config.keySecret}`).toString('base64');
    const response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: input.amountMinor,
        currency: input.currency,
        receipt: input.receipt,
        notes: input.notes ?? {},
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Razorpay order creation failed: ${errText}`);
    }

    const data = (await response.json()) as { id: string; amount: number; currency: string };
    return {
      provider: 'razorpay',
      providerOrderId: data.id,
      amountMinor: data.amount,
      currency: data.currency,
    };
  }

  /**
   * Verifies Razorpay checkout signature: HMAC-SHA256(order_id + "|" + payment_id, key_secret)
   * Uses timingSafeEqual to prevent timing side-channel attacks.
   */
  verifyCheckoutSignature(input: VerifyPaymentInput): boolean {
    if (!input.providerOrderId || !input.providerPaymentId || !input.providerSignature) {
      return false;
    }
    const payload = `${input.providerOrderId}|${input.providerPaymentId}`;
    const expected = crypto
      .createHmac('sha256', this.config.keySecret)
      .update(payload)
      .digest('hex');

    const expectedBuf = Buffer.from(expected, 'utf8');
    const actualBuf = Buffer.from(input.providerSignature, 'utf8');
    if (expectedBuf.length !== actualBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(expectedBuf, actualBuf);
  }

  /**
   * Verifies Razorpay webhook signature using RAZORPAY_WEBHOOK_SECRET.
   */
  verifyWebhookSignature(rawBody: string, signatureHeader: string): boolean {
    if (!this.config.webhookSecret || !signatureHeader) return false;
    const expected = crypto
      .createHmac('sha256', this.config.webhookSecret)
      .update(rawBody)
      .digest('hex');

    const expectedBuf = Buffer.from(expected, 'utf8');
    const actualBuf = Buffer.from(signatureHeader, 'utf8');
    if (expectedBuf.length !== actualBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(expectedBuf, actualBuf);
  }

  async refundPayment(input: RefundInput): Promise<RefundResult> {
    const auth = Buffer.from(`${this.config.keyId}:${this.config.keySecret}`).toString('base64');
    const response = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(input.providerPaymentId)}/refund`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...(input.amountMinor ? { amount: input.amountMinor } : {}),
          notes: { reason: input.reason },
        }),
      }
    );

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Razorpay refund failed: ${errText}`);
    }

    const data = (await response.json()) as { id: string; status: string };
    return {
      refundId: data.id,
      status: data.status === 'processed' ? 'processed' : 'pending',
    };
  }
}
