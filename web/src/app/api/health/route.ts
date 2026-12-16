import { NextResponse } from 'next/server';

const BACKEND = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'https://puente-production-795b5cac.up.railway.app';

export async function GET() {
  try {
    const upstream = await fetch(`${BACKEND}/api/health`);
    const data = await upstream.json() as unknown;
    return NextResponse.json(data, { status: upstream.status });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Backend unreachable' },
      { status: 502 }
    );
  }
}
