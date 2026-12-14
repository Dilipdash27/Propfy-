import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/db/supabase';
import { RazorpayGateway } from '@/lib/payments/razorpay';

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = getSupabaseAdminClient();
  const { data: userData } = await supabase.auth.getUser(authHeader.slice(7));
  if (!userData.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, is_suspended')
    .eq('id', userData.user.id)
    .single();

  if (!profile || profile.role !== 'admin' || profile.is_suspended) {
    return NextResponse.json({ error: 'Forbidden: admin only' }, { status: 403 });
  }

  const { paymentId, reason } = await req.json();
  const { data: payment } = await supabase
    .from('payments')
    .select('*')
    .eq('id', paymentId)
    .single();

  if (!payment || !payment.provider_payment_id || payment.status !== 'captured') {
    return NextResponse.json({ error: 'Payment not eligible for refund' }, { status: 400 });
  }

  const gateway = new RazorpayGateway({
    keyId: process.env.RAZORPAY_KEY_ID ?? '',
    keySecret: process.env.RAZORPAY_KEY_SECRET ?? '',
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET ?? '',
  });

  const refund = await gateway.refundPayment({
    providerPaymentId: payment.provider_payment_id,
    amountMinor: payment.amount_minor,
    reason: reason ?? 'Admin approved refund',
  });

  const { data: updated, error } = await supabase
    .from('payments')
    .update({
      status: 'refunded',
      refund_id: refund.refundId,
      refund_reason: reason ?? 'Admin approved refund',
    })
    .eq('id', paymentId)
    .select('*')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ payment: updated, refund });
}
