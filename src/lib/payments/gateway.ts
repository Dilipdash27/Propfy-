// src/lib/payments/gateway.ts
import { PaymentProviderType } from '../types/domain';

export interface CreateOrderInput {
  amountMinor: number;
  currency: string;
  receipt: string;
  notes?: Record<string, string>;
}

export interface CreateOrderResult {
  provider: PaymentProviderType;
  providerOrderId: string;
  amountMinor: number;
  currency: string;
}

export interface VerifyPaymentInput {
  providerOrderId: string;
  providerPaymentId: string;
  providerSignature: string;
}

export interface RefundInput {
  providerPaymentId: string;
  amountMinor?: number;
  reason: string;
}

export interface RefundResult {
  refundId: string;
  status: 'processed' | 'pending';
}

export interface PaymentGateway {
  readonly provider: PaymentProviderType;
  createOrder(input: CreateOrderInput): Promise<CreateOrderResult>;
  verifyCheckoutSignature(input: VerifyPaymentInput): boolean;
  verifyWebhookSignature(rawBody: string, signatureHeader: string): boolean;
  refundPayment(input: RefundInput): Promise<RefundResult>;
}
