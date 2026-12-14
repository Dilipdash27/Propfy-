import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/db/supabase';
import { detectLanguageFromText, LANGUAGE_PACKS } from '@/lib/ai/i18n';
import { matchVerifiedProperties, parseBuyerRequirements } from '@/lib/ai/matcher';
import { toPublicPropertyDTO } from '@/lib/security/masking';
import { BuyerRequirements, PropertyRecord, SupportedLanguage } from '@/lib/types/domain';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const message = String(body.message ?? '').trim();
    if (!message) {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 });
    }

    const language: SupportedLanguage = body.language ?? detectLanguageFromText(message);
    const previousRequirements: BuyerRequirements = body.previousRequirements ?? {};
    const requirements = parseBuyerRequirements(message, previousRequirements);

    const supabase = getSupabaseAdminClient();
    const { data: rows, error } = await supabase
      .from('properties')
      .select('*, profiles!properties_seller_id_fkey(role)')
      .eq('verification_status', 'verified')
      .eq('is_available', true)
      .lt('fraud_score', 70)
      .limit(100);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const properties: PropertyRecord[] = (rows ?? []).map((row: Record<string, unknown>) => ({
      id: String(row.id),
      sellerId: String(row.seller_id),
      title: String(row.title),
      description: String(row.description),
      propertyType: row.property_type as PropertyRecord['propertyType'],
      transactionType: row.transaction_type as PropertyRecord['transactionType'],
      bedrooms: row.bedrooms as number | null,
      bathrooms: row.bathrooms as number | null,
      areaSqft: Number(row.area_sqft),
      priceInr: Number(row.price_inr),
      currency: String(row.currency),
      countryCode: String(row.country_code),
      state: String(row.state),
      city: String(row.city),
      locality: String(row.locality),
      addressLine: String(row.address_line),
      amenities: (row.amenities as string[]) ?? [],
      photoUrls: [],
      listingTier: row.listing_tier as PropertyRecord['listingTier'],
      verificationStatus: row.verification_status as PropertyRecord['verificationStatus'],
      isAvailable: Boolean(row.is_available),
      fraudScore: Number(row.fraud_score ?? 0),
      fraudFlags: [],
      viewsCount: Number(row.views_count ?? 0),
      enquiriesCount: Number(row.enquiries_count ?? 0),
      createdAt: String(row.created_at),
    }));

    const matches = matchVerifiedProperties(properties, requirements, 5);
    const recommended = matches
      .map((m) => {
        const dto = toPublicPropertyDTO(m.property, 'seller_owner');
        return dto ? { property: dto, matchScore: m.score, matchReasons: m.reasons } : null;
      })
      .filter(Boolean);

    const pack = LANGUAGE_PACKS[language];
    const reply =
      recommended.length > 0
        ? `Found ${recommended.length} verified properties matching your requirements. ${pack.unlockPrompt}`
        : pack.noMatches;

    return NextResponse.json({
      reply,
      language,
      extractedRequirements: requirements,
      recommendedProperties: recommended,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'AI assistant error' },
      { status: 500 }
    );
  }
}
