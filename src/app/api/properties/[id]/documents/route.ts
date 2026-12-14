import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/db/supabase';

/**
 * Generates short-lived signed upload/view URLs for the private 'property-documents' bucket.
 * Only the listing owner or an active admin may access these documents.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: propertyId } = await context.params;
    const authHeader = req.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = getSupabaseAdminClient();
    const { data: userData, error: authErr } = await supabase.auth.getUser(authHeader.slice(7));
    if (authErr || !userData.user) {
      return NextResponse.json({ error: 'Invalid session' }, { status: 401 });
    }

    const { data: property } = await supabase
      .from('properties')
      .select('id, seller_id')
      .eq('id', propertyId)
      .single();

    if (!property || property.seller_id !== userData.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { documentType, fileName } = await req.json();
    const storagePath = `${userData.user.id}/${propertyId}/${Date.now()}_${fileName}`;

    const { data: signed, error: signErr } = await supabase.storage
      .from('property-documents')
      .createSignedUploadUrl(storagePath);

    if (signErr) {
      return NextResponse.json({ error: signErr.message }, { status: 500 });
    }

    const { data: docRow, error: insertErr } = await supabase
      .from('property_documents')
      .insert({
        property_id: propertyId,
        seller_id: userData.user.id,
        document_type: documentType,
        storage_path: storagePath,
        review_status: 'pending',
      })
      .select('id, document_type, review_status')
      .single();

    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 400 });
    }

    return NextResponse.json({ document: docRow, signedUploadUrl: signed.signedUrl }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Document upload failed' },
      { status: 500 }
    );
  }
}
