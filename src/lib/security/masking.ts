// src/lib/security/masking.ts
import { PropertyRecord, PublicPropertyDTO, UserProfile } from '../types/domain';

export const NON_GUARANTEE_DISCLOSURE =
  'Important Notice: Your payment unlocks verified seller contact details and lead access only. ' +
  'It is not a guarantee of property ownership, legal title, availability, or a successful transaction. ' +
  'Buyers should independently verify original property documents and legal clearances before making any property payment.';

/**
 * Converts a full database PropertyRecord into a public-safe DTO.
 * Rejects unverified or unavailable properties and strips exact addressLine & seller PII.
 */
export function toPublicPropertyDTO(
  property: PropertyRecord,
  sellerRole: UserProfile['role']
): PublicPropertyDTO | null {
  if (property.verificationStatus !== 'verified' || !property.isAvailable) {
    return null;
  }

  return {
    id: property.id,
    title: property.title,
    description: property.description,
    propertyType: property.propertyType,
    transactionType: property.transactionType,
    bedrooms: property.bedrooms ?? null,
    bathrooms: property.bathrooms ?? null,
    areaSqft: property.areaSqft,
    priceInr: property.priceInr,
    currency: property.currency,
    countryCode: property.countryCode,
    state: property.state,
    city: property.city,
    locality: property.locality,
    amenities: property.amenities,
    photoUrls: property.photoUrls,
    listingTier: property.listingTier,
    verificationStatus: 'verified',
    isAvailable: true,
    sellerBadge: sellerRole === 'seller_dealer' ? 'Verified Dealer' : 'Verified Owner',
    contactLocked: true,
    viewsCount: property.viewsCount,
    createdAt: property.createdAt,
  };
}

/**
 * Masks a phone number for UI display before unlock, e.g. +91 98XXXXXX12
 */
export function maskPhoneNumber(phoneE164?: string | null): string {
  if (!phoneE164 || phoneE164.length < 6) return '+91 XXXXX XXXXX';
  const prefix = phoneE164.slice(0, 5);
  const suffix = phoneE164.slice(-2);
  return `${prefix}XXXXXX${suffix}`;
}
