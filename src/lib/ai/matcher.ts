// src/lib/ai/matcher.ts
import { BuyerRequirements, PropertyRecord, PropertyType, TransactionType } from '../types/domain';

const KNOWN_CITIES = [
  'bhubaneswar',
  'cuttack',
  'puri',
  'bengaluru',
  'bangalore',
  'mumbai',
  'delhi',
  'hyderabad',
  'pune',
  'chennai',
  'kolkata',
];

/**
 * Extracts structured BuyerRequirements from natural language (English/Hindi/Odia transliterations).
 * Example: "I want to buy a two-bedroom flat in Bhubaneswar within ₹50 lakh"
 */
export function parseBuyerRequirements(message: string, existing: BuyerRequirements = {}): BuyerRequirements {
  const lower = message.toLowerCase();
  const req: BuyerRequirements = { ...existing };

  // Transaction type
  if (/\b(rent|lease|किराए|ଭଡ଼ା)\b/i.test(lower)) {
    req.transactionType = 'rent';
  } else if (/\b(buy|purchase|खरीद|କିଣିବା)\b/i.test(lower)) {
    req.transactionType = 'buy';
  }

  // Property type
  const typeMap: Array<[RegExp, PropertyType]> = [
    [/\b(flat|apartment|फ्लैट|ଫ୍ଲାଟ୍)\b/i, 'flat'],
    [/\b(villa|विला)\b/i, 'villa'],
    [/\b(house|home|मकान|ଘର)\b/i, 'house'],
    [/\b(plot|land|जमीन|ଜମି)\b/i, 'plot'],
    [/\b(commercial|office|shop|दुकान)\b/i, 'commercial'],
  ];
  for (const [regex, pType] of typeMap) {
    if (regex.test(lower)) {
      req.propertyType = pType;
      break;
    }
  }

  // Bedrooms (e.g. "2 bhk", "two-bedroom", "3bhk")
  const numWordMap: Record<string, number> = {
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
  };
  const bhkMatch = lower.match(/\b(\d)\s*[-\s]?(bhk|bedroom|bedrooms|bed)\b/i);
  if (bhkMatch) {
    req.bedrooms = parseInt(bhkMatch[1], 10);
  } else {
    for (const [word, num] of Object.entries(numWordMap)) {
      if (new RegExp(`\\b${word}\\s*[-\s]?(bhk|bedroom|bedrooms)\\b`, 'i').test(lower)) {
        req.bedrooms = num;
        break;
      }
    }
  }

  // Budget in Lakh / Crore / Rupees
  const croreMatch = lower.match(/(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(?:cr|crore|करोड़|କୋଟି)/i);
  const lakhMatch = lower.match(/(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(?:l|lac|lakh|lakhs|लाख|ଲକ୍ଷ)/i);
  if (croreMatch) {
    req.maxPriceInr = Math.round(parseFloat(croreMatch[1]) * 10_000_000);
  } else if (lakhMatch) {
    req.maxPriceInr = Math.round(parseFloat(lakhMatch[1]) * 100_000);
  }

  // City detection
  for (const city of KNOWN_CITIES) {
    if (lower.includes(city)) {
      req.city = city === 'bangalore' ? 'Bengaluru' : city.charAt(0).toUpperCase() + city.slice(1);
      break;
    }
  }

  // Timeline
  if (/\b(immediate|urgent|this month|तुरंत)\b/i.test(lower)) {
    req.timeline = 'immediate';
  } else if (/\b(\d+\s*months?)\b/i.test(lower)) {
    const m = lower.match(/\b(\d+\s*months?)\b/i);
    if (m) req.timeline = m[1];
  }

  return req;
}

export interface PropertyMatch {
  property: PropertyRecord;
  score: number;
  reasons: string[];
}

/**
 * Matches ONLY verified, available, non-suspicious listings against BuyerRequirements.
 * Never returns unverified or high-fraud-score listings.
 */
export function matchVerifiedProperties(
  allProperties: PropertyRecord[],
  req: BuyerRequirements,
  limit = 5
): PropertyMatch[] {
  const verifiedOnly = allProperties.filter(
    (p) => p.verificationStatus === 'verified' && p.isAvailable && p.fraudScore < 70
  );

  const matches: PropertyMatch[] = [];

  for (const p of verifiedOnly) {
    // Hard filters
    if (req.transactionType && p.transactionType !== req.transactionType) continue;
    if (req.propertyType && p.propertyType !== req.propertyType) continue;
    if (req.city && p.city.toLowerCase() !== req.city.toLowerCase()) continue;
    if (req.maxPriceInr && p.priceInr > req.maxPriceInr) continue;
    if (req.minPriceInr && p.priceInr < req.minPriceInr) continue;
    if (req.bedrooms && p.bedrooms !== undefined && p.bedrooms !== null && p.bedrooms < req.bedrooms) {
      continue;
    }

    let score = 60;
    const reasons: string[] = [];

    if (req.city && p.city.toLowerCase() === req.city.toLowerCase()) {
      score += 15;
      reasons.push(`Located in ${p.locality}, ${p.city}`);
    }
    if (req.maxPriceInr && p.priceInr <= req.maxPriceInr) {
      score += 10;
      const lakhs = (p.priceInr / 100_000).toFixed(1);
      reasons.push(`Within your budget at ₹${lakhs} lakh`);
    }
    if (req.bedrooms && p.bedrooms === req.bedrooms) {
      score += 10;
      reasons.push(`Matches your ${p.bedrooms} BHK requirement`);
    }
    if (req.locality && p.locality.toLowerCase().includes(req.locality.toLowerCase())) {
      score += 5;
      reasons.push(`In preferred locality ${p.locality}`);
    }
    if (p.listingTier === 'featured' || p.listingTier === 'premium') {
      score += 2;
    }

    matches.push({
      property: p,
      score: Math.min(100, score),
      reasons,
    });
  }

  return matches.sort((a, b) => b.score - a.score).slice(0, limit);
}
