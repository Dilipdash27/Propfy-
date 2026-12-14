import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    service: 'propai-india-marketplace',
    timestamp: new Date().toISOString(),
  });
}
