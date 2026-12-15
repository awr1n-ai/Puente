import { NextRequest, NextResponse } from 'next/server';

const BACKEND = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'https://puente-production-795b5cac.up.railway.app';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json() as unknown;
    const upstream = await fetch(`${BACKEND}/api/gaian/quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await upstream.json() as unknown;
    return NextResponse.json(data, { status: upstream.status });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Upstream error' },
      { status: 502 }
    );
  }
}
