// src/lib/db/repository.ts
import {
  ConsentRecord,
  ContactUnlockRecord,
  LeadRecord,
  PaymentRecord,
  PricingConfig,
  PropertyDocument,
  PropertyRecord,
  UnlockedSellerContact,
  UnlockTier,
  UserProfile,
} from '../types/domain';
import { NON_GUARANTEE_DISCLOSURE } from '../security/masking';

export interface MarketplaceRepository {
  getProfileById(id: string): Promise<UserProfile | null>;
  getPropertyById(id: string): Promise<PropertyRecord | null>;
  listVerifiedProperties(): Promise<PropertyRecord[]>;
  getPricingConfig(code: string): Promise<PricingConfig | null>;
  updatePricingConfig(code: string, amountMinor: number, isActive: boolean): Promise<PricingConfig>;
  getContactUnlock(buyerId: string, propertyId: string): Promise<ContactUnlockRecord | null>;
  createPayment(payment: PaymentRecord): Promise<PaymentRecord>;
  getPaymentById(id: string): Promise<PaymentRecord | null>;
  getPaymentByProviderOrderId(orderId: string): Promise<PaymentRecord | null>;
  executeAtomicContactUnlock(params: {
    paymentId: string;
    providerPaymentId: string;
    providerSignature: string;
    buyerId: string;
    propertyId: string;
    tier: UnlockTier;
    acknowledgementAccepted: boolean;
  }): Promise<UnlockedSellerContact>;
  markPaymentRefunded(paymentId: string, refundId: string, reason: string): Promise<PaymentRecord>;
  getUserConsents(userId: string): Promise<ConsentRecord[]>;
  upsertConsent(record: ConsentRecord): Promise<ConsentRecord>;
  createLead(lead: LeadRecord): Promise<LeadRecord>;
  listPropertyDocuments(propertyId: string): Promise<PropertyDocument[]>;
  reviewProperty(params: {
    propertyId: string;
    adminId: string;
    status: 'verified' | 'rejected' | 'suspended';
    notes?: string;
  }): Promise<PropertyRecord>;
}

/**
 * In-memory repository for deterministic unit/integration testing without network/DB.
 */
export class InMemoryMarketplaceRepository implements MarketplaceRepository {
  public profiles = new Map<string, UserProfile>();
  public properties = new Map<string, PropertyRecord>();
  public documents = new Map<string, PropertyDocument[]>();
  public pricing = new Map<string, PricingConfig>();
  public payments = new Map<string, PaymentRecord>();
  public unlocks = new Map<string, ContactUnlockRecord>();
  public consents = new Map<string, ConsentRecord[]>();
  public leads: LeadRecord[] = [];

  constructor() {
    this.pricing.set('buyer_unlock_basic', {
      code: 'buyer_unlock_basic',
      displayName: 'Basic Verified Seller Contact',
      purpose: 'contact_unlock_basic',
      amountMinor: 4900,
      currency: 'INR',
      features: ['Verified seller phone number'],
      isActive: true,
    });
    this.pricing.set('buyer_unlock_premium', {
      code: 'buyer_unlock_premium',
      displayName: 'Premium Property Lead & Contact Access',
      purpose: 'contact_unlock_premium',
      amountMinor: 9900,
      currency: 'INR',
      features: ['Verified seller phone & email', 'Priority AI callback'],
      isActive: true,
    });
  }

  async getProfileById(id: string): Promise<UserProfile | null> {
    return this.profiles.get(id) ?? null;
  }

  async getPropertyById(id: string): Promise<PropertyRecord | null> {
    return this.properties.get(id) ?? null;
  }

  async listVerifiedProperties(): Promise<PropertyRecord[]> {
    return Array.from(this.properties.values()).filter(
      (p) => p.verificationStatus === 'verified' && p.isAvailable && p.fraudScore < 70
    );
  }

  async getPricingConfig(code: string): Promise<PricingConfig | null> {
    return this.pricing.get(code) ?? null;
  }

  async updatePricingConfig(code: string, amountMinor: number, isActive: boolean): Promise<PricingConfig> {
    const existing = this.pricing.get(code);
    if (!existing) throw new Error(`Pricing config '${code}' not found`);
    const updated: PricingConfig = { ...existing, amountMinor, isActive };
    this.pricing.set(code, updated);
    return updated;
  }

  async getContactUnlock(buyerId: string, propertyId: string): Promise<ContactUnlockRecord | null> {
    return this.unlocks.get(`${buyerId}:${propertyId}`) ?? null;
  }

  async createPayment(payment: PaymentRecord): Promise<PaymentRecord> {
    this.payments.set(payment.id, payment);
    return payment;
  }

  async getPaymentById(id: string): Promise<PaymentRecord | null> {
    return this.payments.get(id) ?? null;
  }

  async getPaymentByProviderOrderId(orderId: string): Promise<PaymentRecord | null> {
    return Array.from(this.payments.values()).find((p) => p.providerOrderId === orderId) ?? null;
  }

  async executeAtomicContactUnlock(params: {
    paymentId: string;
    providerPaymentId: string;
    providerSignature: string;
    buyerId: string;
    propertyId: string;
    tier: UnlockTier;
    acknowledgementAccepted: boolean;
  }): Promise<UnlockedSellerContact> {
    if (!params.acknowledgementAccepted) {
      throw new Error('Buyer must accept non-guarantee disclosure before unlocking contact');
    }

    const payment = this.payments.get(params.paymentId);
    if (!payment) throw new Error('Payment record not found');
    if (payment.userId !== params.buyerId) throw new Error('Payment does not belong to buyer');

    const property = this.properties.get(params.propertyId);
    if (!property || property.verificationStatus !== 'verified' || !property.isAvailable) {
      throw new Error('Property is not verified or unavailable');
    }

    const seller = this.profiles.get(property.sellerId);
    if (!seller || !seller.phoneE164) {
      throw new Error('Seller contact information unavailable');
    }

    const key = `${params.buyerId}:${params.propertyId}`;
    let unlock = this.unlocks.get(key);

    if (!unlock) {
      this.payments.set(payment.id, {
        ...payment,
        status: 'captured',
        providerPaymentId: params.providerPaymentId,
        providerSignature: params.providerSignature,
        verifiedOnServer: true,
      });

      unlock = {
        id: `unlock_${payment.id}`,
        buyerId: params.buyerId,
        propertyId: params.propertyId,
        sellerId: seller.id,
        paymentId: payment.id,
        tier: params.tier,
        acknowledgementAccepted: true,
        unlockedAt: new Date().toISOString(),
      };
      this.unlocks.set(key, unlock);
      property.enquiriesCount += 1;
    }

    return {
      unlockId: unlock.id,
      propertyId: property.id,
      tier: unlock.tier,
      sellerName: seller.fullName,
      sellerPhone: seller.phoneE164,
      sellerEmail: unlock.tier === 'premium_99' ? seller.email ?? null : null,
      exactAddress: property.addressLine,
      disclaimer: NON_GUARANTEE_DISCLOSURE,
    };
  }

  async markPaymentRefunded(paymentId: string, refundId: string, reason: string): Promise<PaymentRecord> {
    const existing = this.payments.get(paymentId);
    if (!existing) throw new Error('Payment not found');
    const updated: PaymentRecord = {
      ...existing,
      status: 'refunded',
      refundId,
      refundReason: reason,
    };
    this.payments.set(paymentId, updated);
    return updated;
  }

  async getUserConsents(userId: string): Promise<ConsentRecord[]> {
    return this.consents.get(userId) ?? [];
  }

  async upsertConsent(record: ConsentRecord): Promise<ConsentRecord> {
    const list = this.consents.get(record.userId) ?? [];
    const filtered = list.filter((c) => c.consentType !== record.consentType);
    filtered.push(record);
    this.consents.set(record.userId, filtered);
    return record;
  }

  async createLead(lead: LeadRecord): Promise<LeadRecord> {
    this.leads.push(lead);
    return lead;
  }

  async listPropertyDocuments(propertyId: string): Promise<PropertyDocument[]> {
    return this.documents.get(propertyId) ?? [];
  }

  async reviewProperty(params: {
    propertyId: string;
    adminId: string;
    status: 'verified' | 'rejected' | 'suspended';
    notes?: string;
  }): Promise<PropertyRecord> {
    const property = this.properties.get(params.propertyId);
    if (!property) throw new Error('Property not found');
    const updated: PropertyRecord = {
      ...property,
      verificationStatus: params.status,
    };
    this.properties.set(params.propertyId, updated);
    return updated;
  }
}
