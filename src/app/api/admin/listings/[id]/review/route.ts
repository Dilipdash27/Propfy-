import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/db/supabase';

async function requireAdmin(req: NextRequest) {
  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;
  const supabase = getSupabaseAdminClient();
  const { data: userData } = await supabase.auth.getUser(authHeader.slice(7));
  if (!userData.user) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role, is_suspended')
    .eq('id', userData.user.id)
    .single();

  if (!profile || profile.role !== 'admin' || profile.is_suspended) return null;
  return { supabase, adminId: profile.id };
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await requireAdmin(req);
  if (!ctx) return NextResponse.json({ error: 'Forbidden: admin only' }, { status: 403 });

  const { id: propertyId } = await context.params;
  const { status, notes } = await req.json();
  if (!['verified', 'rejected', 'suspended'].includes(status)) {
    return NextResponse.json({ error: 'Invalid verification status' }, { status: 400 });
  }

  const { data, error } = await ctx.supabase
    .from('properties')
    .update({
      verification_status: status,
      verification_notes: notes ?? null,
      verified_by: ctx.adminId,
      verified_at: new Date().toISOString(),
    })
    .eq('id', propertyId)
    .select('id, verification_status, verified_at')
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await ctx.supabase.from('audit_logs').insert({
    actor_id: ctx.adminId,
    action: `listing_${status}`,
    entity_type: 'property',
    entity_id: propertyId,
    details: { notes },
  });

  return NextResponse.json({ property: data });
}
