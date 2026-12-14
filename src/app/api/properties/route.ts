import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/db/supabase';
import { assessListingFraud } from '@/lib/security/fraud';
import { toPublicPropertyDTO } from '@/lib/security/masking';
import { PropertyRecord } from '@/lib/types/domain';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const city = searchParams.get('city');
    const propertyType = searchParams.get('propertyType');
    const maxPrice = searchParams.get('maxPriceInr');
    const minBedrooms = searchParams.get('bedrooms');

    const supabase = getSupabaseAdminClient();
    let query = supabase
      .from('properties')
      .select('*, profiles!properties_seller_id_fkey(role)')
      .eq('verification_status', 'verified')
      .eq('is_available', true)
      .lt('fraud_score', 70)
      .order('listing_tier', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(50);

    if (city) query = query.ilike('city', `%${city}%`);
    if (propertyType) query = query.eq('property_type', propertyType);
    if (maxPrice) query = query.lte('price_inr', Number(maxPrice));
    if (minBedrooms) query = query.gte('bedrooms', Number(minBedrooms));

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const publicListings = (data ?? [])
      .map((row: Record<string, unknown>) => {
        const record: PropertyRecord = {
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
          fraudFlags: (row.fraud_flags as string[]) ?? [],
          viewsCount: Number(row.views_count ?? 0),
          enquiriesCount: Number(row.enquiries_count ?? 0),
          createdAt: String(row.created_at),
        };
        const sellerProfile = row.profiles as { role?: string } | null;
        return toPublicPropertyDTO(record, (sellerProfile?.role as 'seller_owner' | 'seller_dealer') ?? 'seller_owner');
      })
      .filter(Boolean);

    return NextResponse.json({ properties: publicListings });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to fetch properties' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const token = authHeader.slice(7);
    const supabase = getSupabaseAdminClient();
    const { data: userData, error: authErr } = await supabase.auth.getUser(token);
    if (authErr || !userData.user) {
      return NextResponse.json({ error: 'Invalid session' }, { status: 401 });
    }

    const body = await req.json();
    const { data: existing } = await supabase
      .from('properties')
      .select('id, seller_id, title, description, city, locality, property_type, area_sqft, price_inr')
      .eq('city', body.city)
      .limit(100);

    const fraud = assessListingFraud(
      {
        id: 'new',
        sellerId: userData.user.id,
        title: body.title,
        description: body.description,
        city: body.city,
        locality: body.locality,
        propertyType: body.propertyType,
        areaSqft: Number(body.areaSqft),
        priceInr: Number(body.priceInr),
        photoUrls: body.photoUrls ?? [],
      },
      (existing ?? []) as unknown as PropertyRecord[]
    );

    const { data: inserted, error } = await supabase
      .from('properties')
      .insert({
        seller_id: userData.user.id,
        title: body.title,
        description: body.description,
        property_type: body.propertyType,
        transaction_type: body.transactionType ?? 'buy',
        bedrooms: body.bedrooms ?? null,
        bathrooms: body.bathrooms ?? null,
        area_sqft: Number(body.areaSqft),
        price_inr: Number(body.priceInr),
        state: body.state,
        city: body.city,
        locality: body.locality,
        address_line: body.addressLine,
        amenities: body.amenities ?? [],
        verification_status: 'pending_review',
        listing_tier: 'free',
        fraud_score: fraud.score,
        fraud_flags: fraud.flags,
      })
      .select('id, verification_status, fraud_score')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ property: inserted, fraudAssessment: fraud }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to submit property' },
      { status: 500 }
    );
  }
}
