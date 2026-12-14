import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import { InMemoryMarketplaceRepository } from '../src/lib/db/repository';
import { RazorpayGateway } from '../src/lib/payments/razorpay';
import { ContactUnlockService, PaymentVerificationError } from '../src/lib/payments/unlock-service';
import { CreateOrderInput, CreateOrderResult, PaymentGateway, RefundInput, RefundResult } from '../src/lib/payments/gateway';

class MockRazorpayGateway extends RazorpayGateway implements PaymentGateway {
  override async createOrder(input: CreateOrderInput): Promise<CreateOrderResult> {
    return {
      provider: 'razorpay',
      providerOrderId: `order_${Date.now()}`,
      amountMinor: input.amountMinor,
      currency: input.currency,
    };
  }
  override async refundPayment(_input: RefundInput): Promise<RefundResult> {
    return { refundId: 'rfnd_test_1', status: 'processed' };
  }
}

function setupRepo() {
  const repo = new InMemoryMarketplaceRepository();
  repo.profiles.set('buyer-1', {
    id: 'buyer-1',
    role: 'buyer',
    fullName: 'Riya Sharma',
    phoneE164: '+919811111111',
    preferredLanguage: 'en',
    kycStatus: 'unverified',
    countryCode: 'IN',
    isSuspended: false,
  });
  repo.profiles.set('seller-1', {
    id: 'seller-1',
    role: 'seller_owner',
    fullName: 'Subham Mohanty',
    email: 'subham@example.com',
    phoneE164: '+919437012345',
    preferredLanguage: 'or',
    kycStatus: 'verified',
    countryCode: 'IN',
    isSuspended: false,
  });
  repo.properties.set('prop-1', {
    id: 'prop-1',
    sellerId: 'seller-1',
    title: '2 BHK Flat in Patia',
    description: 'Verified 2 BHK flat with covered parking.',
    propertyType: 'flat',
    transactionType: 'buy',
    bedrooms: 2,
    bathrooms: 2,
    areaSqft: 1100,
    priceInr: 4500000,
    currency: 'INR',
    countryCode: 'IN',
    state: 'Odisha',
    city: 'Bhubaneswar',
    locality: 'Patia',
    addressLine: 'Flat 302, Green Residency, Patia',
    amenities: ['Parking'],
    photoUrls: ['https://example.com/1.jpg'],
    listingTier: 'free',
    verificationStatus: 'verified',
    isAvailable: true,
    fraudScore: 0,
    fraudFlags: [],
    viewsCount: 0,
    enquiriesCount: 0,
    createdAt: new Date().toISOString(),
  });
  return repo;
}

test('ContactUnlockService enforces non-guarantee acknowledgement and server-side ₹49/₹99 pricing', async () => {
  const repo = setupRepo();
  const gateway = new MockRazorpayGateway({
    keyId: 'rzp_test_123',
    keySecret: 'super_secret_key',
    webhookSecret: 'webhook_secret',
  });
  const service = new ContactUnlockService(repo, gateway);

  await assert.rejects(
    () =>
      service.initiateUnlockOrder({
        buyerId: 'buyer-1',
        propertyId: 'prop-1',
        tier: 'basic_49',
        acknowledgementAccepted: false,
      }),
    PaymentVerificationError
  );

  const order = await service.initiateUnlockOrder({
    buyerId: 'buyer-1',
    propertyId: 'prop-1',
    tier: 'basic_49',
    acknowledgementAccepted: true,
  });

  assert.equal(order.amountMinor, 4900);
  assert.equal(order.currency, 'INR');
  assert.match(order.disclosure, /not a guarantee/i);

  // Tampered signature must be rejected
  await assert.rejects(
    () =>
      service.verifyAndUnlock({
        buyerId: 'buyer-1',
        paymentId: order.paymentId,
        providerOrderId: order.providerOrderId,
        providerPaymentId: 'pay_123',
        providerSignature: 'forged_signature',
        acknowledgementAccepted: true,
      }),
    PaymentVerificationError
  );

  // Valid HMAC-SHA256 signature unlocks seller contact atomically
  const validSig = crypto
    .createHmac('sha256', 'super_secret_key')
    .update(`${order.providerOrderId}|pay_123`)
    .digest('hex');

  const unlocked = await service.verifyAndUnlock({
    buyerId: 'buyer-1',
    paymentId: order.paymentId,
    providerOrderId: order.providerOrderId,
    providerPaymentId: 'pay_123',
    providerSignature: validSig,
    acknowledgementAccepted: true,
  });

  assert.equal(unlocked.sellerPhone, '+919437012345');
  assert.equal(unlocked.sellerEmail, null); // basic_49 does not expose email
  assert.equal(unlocked.exactAddress, 'Flat 302, Green Residency, Patia');

  // Duplicate unlock order for same buyer+property is blocked
  await assert.rejects(
    () =>
      service.initiateUnlockOrder({
        buyerId: 'buyer-1',
        propertyId: 'prop-1',
        tier: 'premium_99',
        acknowledgementAccepted: true,
      }),
    PaymentVerificationError
  );
});
