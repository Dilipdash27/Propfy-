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

    const {
      paymentId,
      providerOrderId,
      providerPaymentId,
      providerSignature,
      propertyId,
      tier,
      acknowledgementAccepted,
    } = await req.json();

    const gateway = new RazorpayGateway({
      keyId: process.env.RAZORPAY_KEY_ID ?? '',
      keySecret: process.env.RAZORPAY_KEY_SECRET ?? '',
      webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET ?? '',
    });

    const isValid = gateway.verifyCheckoutSignature({
      providerOrderId,
      providerPaymentId,
      providerSignature,
    });

    if (!isValid) {
      return NextResponse.json({ error: 'Invalid Razorpay signature' }, { status: 400 });
    }

    const { data: unlocked, error: rpcErr } = await supabase.rpc('unlock_seller_contact_atomic', {
      p_payment_id: paymentId,
      p_provider_payment_id: providerPaymentId,
      p_provider_signature: providerSignature,
      p_buyer_id: userData.user.id,
      p_property_id: propertyId,
      p_tier: tier === 'premium_99' ? 'premium_99' : 'basic_49',
      p_acknowledgement: Boolean(acknowledgementAccepted),
    });

    if (rpcErr) {
      return NextResponse.json({ error: rpcErr.message }, { status: 400 });
    }

    return NextResponse.json({
      unlocked: true,
      contact: unlocked?.[0] ?? null,
      disclosure: NON_GUARANTEE_DISCLOSURE,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Payment verification failed' },
      { status: 500 }
    );
  }
}
