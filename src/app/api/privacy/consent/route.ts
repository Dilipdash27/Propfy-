import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/db/supabase';

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = getSupabaseAdminClient();
  const { data: userData } = await supabase.auth.getUser(authHeader.slice(7));
  if (!userData.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { consentType, granted, source } = await req.json();
  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from('consent_records')
    .upsert(
      {
        user_id: userData.user.id,
        consent_type: consentType,
        granted: Boolean(granted),
        source: source ?? 'dashboard',
        granted_at: now,
        revoked_at: granted ? null : now,
      },
      { onConflict: 'user_id,consent_type' }
    )
    .select('*')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ consent: data });
}
