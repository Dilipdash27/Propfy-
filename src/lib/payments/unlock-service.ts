// src/lib/payments/unlock-service.ts
import crypto from 'crypto';
import { MarketplaceRepository } from '../db/repository';
import { assertActiveUser } from '../security/rbac';
import { NON_GUARANTEE_DISCLOSURE } from '../security/masking';
import { PaymentRecord, UnlockedSellerContact, UnlockTier } from '../types/domain';
import { PaymentGateway } from './gateway';

export class PaymentVerificationError extends Error {
  public readonly statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = 'PaymentVerificationError';
  }
}

export class ContactUnlockService {
  constructor(
    private readonly repo: MarketplaceRepository,
    private readonly gateway: PaymentGateway
  ) {}

  async initiateUnlockOrder(params: {
    buyerId: string;
    propertyId: string;
    tier: UnlockTier;
    acknowledgementAccepted: boolean;
  }): Promise<{
    paymentId: string;
    providerOrderId: string;
    amountMinor: number;
    currency: string;
    disclosure: string;
  }> {
    if (!params.acknowledgementAccepted) {
      throw new PaymentVerificationError(
        'You must acknowledge that payment unlocks contact details only and is not a guarantee of ownership or availability.'
      );
    }

    const buyer = await this.repo.getProfileById(params.buyerId);
    assertActiveUser(buyer);

    const property = await this.repo.getPropertyById(params.propertyId);
    if (!property || property.verificationStatus !== 'verified' || !property.isAvailable) {
      throw new PaymentVerificationError('Property is not verified or is unavailable');
    }

    if (property.sellerId === params.buyerId) {
      throw new PaymentVerificationError('Sellers cannot unlock their own listing');
    }

    const existingUnlock = await this.repo.getContactUnlock(params.buyerId, params.propertyId);
    if (existingUnlock) {
      throw new PaymentVerificationError('Contact for this property is already unlocked');
    }

    const pricingCode = params.tier === 'premium_99' ? 'buyer_unlock_premium' : 'buyer_unlock_basic';
    const pricing = await this.repo.getPricingConfig(pricingCode);
    if (!pricing || !pricing.isActive) {
      throw new PaymentVerificationError(`Pricing plan '${pricingCode}' is currently unavailable`);
    }

    const order = await this.gateway.createOrder({
      amountMinor: pricing.amountMinor,
      currency: pricing.currency,
      receipt: `unlock_${params.propertyId.slice(0, 8)}_${Date.now()}`,
      notes: {
        buyerId: params.buyerId,
        propertyId: params.propertyId,
        tier: params.tier,
      },
    });

    const payment: PaymentRecord = {
      id: crypto.randomUUID(),
      userId: params.buyerId,
      provider: order.provider,
      providerOrderId: order.providerOrderId,
      purpose: pricing.purpose,
      referenceId: params.propertyId,
      amountMinor: order.amountMinor,
      currency: order.currency,
      status: 'created',
      verifiedOnServer: false,
      createdAt: new Date().toISOString(),
    };

    await this.repo.createPayment(payment);

    return {
      paymentId: payment.id,
      providerOrderId: order.providerOrderId,
      amountMinor: order.amountMinor,
      currency: order.currency,
      disclosure: NON_GUARANTEE_DISCLOSURE,
    };
  }

  async verifyAndUnlock(params: {
    buyerId: string;
    paymentId: string;
    providerOrderId: string;
    providerPaymentId: string;
    providerSignature: string;
    acknowledgementAccepted: boolean;
  }): Promise<UnlockedSellerContact> {
    const payment = await this.repo.getPaymentById(params.paymentId);
    if (!payment || payment.userId !== params.buyerId) {
      throw new PaymentVerificationError('Payment record not found');
    }

    if (payment.providerOrderId !== params.providerOrderId) {
      throw new PaymentVerificationError('Order ID mismatch');
    }

    const isValid = this.gateway.verifyCheckoutSignature({
      providerOrderId: params.providerOrderId,
      providerPaymentId: params.providerPaymentId,
      providerSignature: params.providerSignature,
    });

    if (!isValid) {
      throw new PaymentVerificationError('Invalid payment signature; contact unlock denied');
    }

    if (!payment.referenceId) {
      throw new PaymentVerificationError('Missing property reference on payment');
    }

    const tier: UnlockTier =
      payment.purpose === 'contact_unlock_premium' ? 'premium_99' : 'basic_49';

    return this.repo.executeAtomicContactUnlock({
      paymentId: payment.id,
      providerPaymentId: params.providerPaymentId,
      providerSignature: params.providerSignature,
      buyerId: params.buyerId,
      propertyId: payment.referenceId,
      tier,
      acknowledgementAccepted: params.acknowledgementAccepted,
    });
  }
}
