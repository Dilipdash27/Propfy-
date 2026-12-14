import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/db/supabase';

export async function GET() {
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from('pricing_configs')
    .select('*')
    .order('amount_minor', { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ pricing: data });
}

export async function PATCH(req: NextRequest) {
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

  const { code, amountMinor, isActive } = await req.json();
  const { data, error } = await supabase
    .from('pricing_configs')
    .update({
      amount_minor: Number(amountMinor),
      is_active: Boolean(isActive),
      updated_by: userData.user.id,
      updated_at: new Date().toISOString(),
    })
    .eq('code', code)
    .select('*')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ pricing: data });
}
