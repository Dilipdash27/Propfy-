// src/lib/security/fraud.ts
import { PropertyRecord } from '../types/domain';

export interface FraudAssessment {
  score: number; // 0 to 100
  flags: string[];
  shouldHoldForReview: boolean;
}

const SUSPICIOUS_PATTERNS = [
  /wire\s*transfer/i,
  /western\s*union/i,
  /pay\s*token\s*advance\s*before\s*visit/i,
  /urgent\s*army\s*transfer/i,
  /whatsapp\s*me\s*on\s*\+?\d{10,}/i,
  /call\s*\+?\d{10,}/i,
];

/**
 * Evaluates a listing for potential fraud, contact-leakage in description,
 * unrealistic pricing, or duplicate submission against existing listings.
 */
export function assessListingFraud(
  candidate: Pick<
    PropertyRecord,
    'id' | 'sellerId' | 'title' | 'description' | 'city' | 'locality' | 'propertyType' | 'areaSqft' | 'priceInr' | 'photoUrls'
  >,
  existingListings: PropertyRecord[]
): FraudAssessment {
  const flags: string[] = [];
  let score = 0;

  // 1. Contact info or scam phrases embedded in description/title (bypassing unlock paywall)
  const combinedText = `${candidate.title} ${candidate.description}`;
  for (const pattern of SUSPICIOUS_PATTERNS) {
    if (pattern.test(combinedText)) {
      flags.push(`suspicious_text:${pattern.source}`);
      score += 30;
    }
  }

  // 2. Price per sqft sanity check for Indian urban/semi-urban real estate
  if (candidate.areaSqft > 0) {
    const pricePerSqft = candidate.priceInr / candidate.areaSqft;
    if (pricePerSqft < 300) {
      flags.push('abnormally_low_price_per_sqft');
      score += 35;
    } else if (pricePerSqft > 150000) {
      flags.push('abnormally_high_price_per_sqft');
      score += 20;
    }
  }

  // 3. Missing photos or very thin description
  if (!candidate.photoUrls || candidate.photoUrls.length === 0) {
    flags.push('no_photos_provided');
    score += 15;
  }
  if (candidate.description.trim().length < 30) {
    flags.push('incomplete_description');
    score += 15;
  }

  // 4. Duplicate detection (same city + locality + area + price by same or different seller)
  const duplicate = existingListings.find(
    (item) =>
      item.id !== candidate.id &&
      item.city.toLowerCase() === candidate.city.toLowerCase() &&
      item.locality.toLowerCase() === candidate.locality.toLowerCase() &&
      item.propertyType === candidate.propertyType &&
      Math.abs(item.areaSqft - candidate.areaSqft) <= 20 &&
      Math.abs(item.priceInr - candidate.priceInr) <= 50000
  );

  if (duplicate) {
    flags.push(`potential_duplicate_of:${duplicate.id}`);
    score += 40;
  }

  const clampedScore = Math.min(100, score);
  return {
    score: clampedScore,
    flags,
    shouldHoldForReview: clampedScore >= 50,
  };
}
