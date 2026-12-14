import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  if (mode === 'subscribe' && token === process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN) {
    return new NextResponse(challenge ?? '', { status: 200 });
  }
  return NextResponse.json({ error: 'Verification failed' }, { status: 403 });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  // Handle inbound messages (e.g., "STOP" opt-out keyword) and delivery status updates
  const entries = body?.entry ?? [];
  for (const entry of entries) {
    for (const change of entry?.changes ?? []) {
      const messages = change?.value?.messages ?? [];
      for (const msg of messages) {
        const text = String(msg?.text?.body ?? '').trim().toUpperCase();
        if (text === 'STOP' || text === 'UNSUBSCRIBE') {
          // In production: look up profile by msg.from and revoke whatsapp_alerts & whatsapp_marketing consent
          console.info(`Opt-out requested by WhatsApp user ${msg.from}`);
        }
      }
    }
  }
  return NextResponse.json({ received: true });
}
