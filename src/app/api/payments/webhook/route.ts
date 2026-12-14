import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/db/supabase';
import { RazorpayGateway } from '@/lib/payments/razorpay';

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get('x-razorpay-signature') ?? '';

    const gateway = new RazorpayGateway({
      keyId: process.env.RAZORPAY_KEY_ID ?? '',
      keySecret: process.env.RAZORPAY_KEY_SECRET ?? '',
      webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET ?? '',
    });

    if (!gateway.verifyWebhookSignature(rawBody, signature)) {
      return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 });
    }

    const event = JSON.parse(rawBody);
    const paymentEntity = event?.payload?.payment?.entity;
    if (event.event === 'payment.captured' && paymentEntity?.order_id) {
      const supabase = getSupabaseAdminClient();
      await supabase
        .from('payments')
        .update({
          status: 'captured',
          provider_payment_id: paymentEntity.id,
          verified_on_server: true,
        })
        .eq('provider_order_id', paymentEntity.order_id);
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Webhook error' },
      { status: 500 }
    );
  }
}
