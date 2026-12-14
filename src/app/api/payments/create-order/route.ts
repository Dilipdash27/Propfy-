import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/db/supabase';
import { RazorpayGateway } from '@/lib/payments/razorpay';
import { NON_GUARANTEE_DISCLOSURE } from '@/lib/security/masking';

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = getSupabaseAdminClient();
    const { data: userData, error: authErr } = await supabase.auth.getUser(authHeader.slice(7));
    if (authErr || !userData.user) {
      return NextResponse.json({ error: 'Invalid session' }, { status: 401 });
    }

    const { propertyId, tier, acknowledgementAccepted } = await req.json();
    if (!acknowledgementAccepted) {
      return NextResponse.json(
        {
          error:
            'You must acknowledge that payment unlocks verified seller contact details only and does not guarantee ownership or availability.',
        },
        { status: 400 }
      );
    }

    const pricingCode = tier === 'premium_99' ? 'buyer_unlock_premium' : 'buyer_unlock_basic';
    const { data: pricing, error: priceErr } = await supabase
      .from('pricing_configs')
      .select('*')
      .eq('code', pricingCode)
      .eq('is_active', true)
      .single();

    if (priceErr || !pricing) {
      return NextResponse.json({ error: 'Pricing configuration unavailable' }, { status: 400 });
    }

    const { data: existingUnlock } = await supabase
      .from('contact_unlocks')
      .select('id')
      .eq('buyer_id', userData.user.id)
      .eq('property_id', propertyId)
      .maybeSingle();

    if (existingUnlock) {
      return NextResponse.json({ error: 'Contact already unlocked for this property' }, { status: 409 });
    }

    const gateway = new RazorpayGateway({
      keyId: process.env.RAZORPAY_KEY_ID ?? '',
      keySecret: process.env.RAZORPAY_KEY_SECRET ?? '',
      webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET ?? '',
    });

    const order = await gateway.createOrder({
      amountMinor: pricing.amount_minor,
      currency: pricing.currency,
      receipt: `unlock_${String(propertyId).slice(0, 8)}_${Date.now()}`,
      notes: { buyerId: userData.user.id, propertyId, tier },
    });

    const { data: paymentRow, error: payErr } = await supabase
      .from('payments')
      .insert({
        user_id: userData.user.id,
        provider: 'razorpay',
        provider_order_id: order.providerOrderId,
        purpose: pricing.purpose,
        reference_id: propertyId,
        amount_minor: order.amountMinor,
        currency: order.currency,
        status: 'created',
        verified_on_server: false,
      })
      .select('id, provider_order_id, amount_minor, currency')
      .single();

    if (payErr) {
      return NextResponse.json({ error: payErr.message }, { status: 500 });
    }

    return NextResponse.json({
      paymentId: paymentRow.id,
      providerOrderId: paymentRow.provider_order_id,
      amountMinor: paymentRow.amount_minor,
      currency: paymentRow.currency,
      razorpayKeyId: process.env.RAZORPAY_KEY_ID,
      disclosure: NON_GUARANTEE_DISCLOSURE,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Order creation failed' },
      { status: 500 }
    );
  }
}
