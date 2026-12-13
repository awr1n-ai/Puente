import { NextRequest, NextResponse } from 'next/server';

const BACKEND = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'https://puente-production-795b5cac.up.railway.app';
const API_KEY = process.env.PUENTE_API_KEY ?? '';

export async function POST(req: NextRequest) {
  if (!API_KEY) {
    return NextResponse.json(
      { ok: false, error: 'PUENTE_API_KEY is not configured on the server.' },
      { status: 503 }
    );
  }

  try {
    const body = await req.json() as unknown;
    const upstream = await fetch(`${BACKEND}/api/escrow/create`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': API_KEY,
      },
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

export async function GET() {
  try {
    const upstream = await fetch(`${BACKEND}/api/escrow/health`);
    const data = await upstream.json() as unknown;
    return NextResponse.json(data, { status: upstream.status });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Upstream error' },
      { status: 502 }
    );
  }
}
