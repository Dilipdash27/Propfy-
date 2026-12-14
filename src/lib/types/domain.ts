// src/lib/types/domain.ts

export type UserRole = 'buyer' | 'seller_owner' | 'seller_dealer' | 'admin';
export type KycStatus = 'unverified' | 'pending' | 'verified' | 'rejected';
export type SupportedLanguage = 'en' | 'hi' | 'or';

export type PropertyType = 'flat' | 'house' | 'villa' | 'plot' | 'commercial';
export type TransactionType = 'buy' | 'rent';
export type ListingTier = 'free' | 'featured' | 'premium';
export type VerificationStatus = 'draft' | 'pending_review' | 'verified' | 'rejected' | 'suspended';

export type DocumentType =
  | 'sale_deed'
  | 'ror_patta'
  | 'encumbrance_cert'
  | 'rera_registration'
  | 'owner_id'
  | 'other';

export type DocumentReviewStatus = 'pending' | 'approved' | 'rejected';

export type PaymentProviderType = 'razorpay' | 'stripe';
export type PaymentPurpose =
  | 'contact_unlock_basic'
  | 'contact_unlock_premium'
  | 'seller_featured'
  | 'seller_subscription';

export type PaymentStatus = 'created' | 'authorized' | 'captured' | 'failed' | 'refunded';
export type UnlockTier = 'basic_49' | 'premium_99';

export type LeadStatus = 'new' | 'qualified' | 'contacted' | 'unlocked' | 'site_visit' | 'closed' | 'lost';
export type ConsentType =
  | 'privacy_policy'
  | 'data_processing'
  | 'whatsapp_alerts'
  | 'whatsapp_marketing'
  | 'ai_voice_calls';

export interface UserProfile {
  id: string;
  role: UserRole;
  fullName: string;
  email?: string | null;
  phoneE164?: string | null;
  preferredLanguage: SupportedLanguage;
  kycStatus: KycStatus;
  city?: string | null;
  countryCode: string;
  isSuspended: boolean;
  deletedAt?: string | null;
}

export interface ConsentRecord {
  userId: string;
  consentType: ConsentType;
  granted: boolean;
  source: string;
  grantedAt: string;
  revokedAt?: string | null;
}

export interface PropertyRecord {
  id: string;
  sellerId: string;
  title: string;
  description: string;
  propertyType: PropertyType;
  transactionType: TransactionType;
  bedrooms?: number | null;
  bathrooms?: number | null;
  areaSqft: number;
  priceInr: number;
  currency: string;
  countryCode: string;
  state: string;
  city: string;
  locality: string;
  addressLine: string; // Private until contact unlock
  pincode?: string | null;
  amenities: string[];
  photoUrls: string[];
  listingTier: ListingTier;
  verificationStatus: VerificationStatus;
  isAvailable: boolean;
  fraudScore: number;
  fraudFlags: string[];
  viewsCount: number;
  enquiriesCount: number;
  createdAt: string;
}

/** Public-safe DTO: never contains seller phone, email, or exact addressLine */
export interface PublicPropertyDTO {
  id: string;
  title: string;
  description: string;
  propertyType: PropertyType;
  transactionType: TransactionType;
  bedrooms?: number | null;
  bathrooms?: number | null;
  areaSqft: number;
  priceInr: number;
  currency: string;
  countryCode: string;
  state: string;
  city: string;
  locality: string;
  amenities: string[];
  photoUrls: string[];
  listingTier: ListingTier;
  verificationStatus: 'verified';
  isAvailable: true;
  sellerBadge: 'Verified Owner' | 'Verified Dealer';
  contactLocked: true;
  viewsCount: number;
  createdAt: string;
}

export interface PropertyDocument {
  id: string;
  propertyId: string;
  sellerId: string;
  documentType: DocumentType;
  storagePath: string;
  reviewStatus: DocumentReviewStatus;
  reviewNotes?: string | null;
  reviewedBy?: string | null;
  createdAt: string;
}

export interface PricingConfig {
  code: string;
  displayName: string;
  purpose: PaymentPurpose;
  amountMinor: number;
  currency: string;
  durationDays?: number | null;
  features: string[];
  isActive: boolean;
}

export interface PaymentRecord {
  id: string;
  userId: string;
  provider: PaymentProviderType;
  providerOrderId: string;
  providerPaymentId?: string | null;
  providerSignature?: string | null;
  purpose: PaymentPurpose;
  referenceId?: string | null;
  amountMinor: number;
  currency: string;
  status: PaymentStatus;
  verifiedOnServer: boolean;
  refundId?: string | null;
  refundReason?: string | null;
  createdAt: string;
}

export interface ContactUnlockRecord {
  id: string;
  buyerId: string;
  propertyId: string;
  sellerId: string;
  paymentId: string;
  tier: UnlockTier;
  acknowledgementAccepted: boolean;
  unlockedAt: string;
}

export interface UnlockedSellerContact {
  unlockId: string;
  propertyId: string;
  tier: UnlockTier;
  sellerName: string;
  sellerPhone: string;
  sellerEmail?: string | null;
  exactAddress: string;
  disclaimer: string;
}

export interface BuyerRequirements {
  transactionType?: TransactionType;
  propertyType?: PropertyType;
  city?: string;
  locality?: string;
  bedrooms?: number;
  minPriceInr?: number;
  maxPriceInr?: number;
  timeline?: string;
}

export interface LeadRecord {
  id: string;
  buyerId: string;
  sellerId?: string | null;
  propertyId?: string | null;
  status: LeadStatus;
  requirements: BuyerRequirements;
  matchScore?: number | null;
  notes?: string | null;
  createdAt: string;
}
