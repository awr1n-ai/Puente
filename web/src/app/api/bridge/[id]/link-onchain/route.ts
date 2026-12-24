import { NextRequest, NextResponse } from "next/server";

/**
 * Proxy for linking a Supabase bridge record to its confirmed on-chain bridge.
 *
 * The browser sends only a transaction hash. The backend reads the real
 * on-chain `bridge_id` out of that transaction's own return value and refuses
 * to write the mapping unless the network reports SUCCESS — so a client cannot
 * assert an on-chain id, and an unconfirmed bridge is never recorded.
 *
 * PUENTE_API_KEY stays server-side.
 */

// BACKEND_API_BASE_URL is server-only and therefore readable at runtime;
// NEXT_PUBLIC_* values are inlined at build time and cannot vary per deploy.
function backendUrl(): string {
  return (
    process.env.BACKEND_API_BASE_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    "https://puente-production-795b5cac.up.railway.app"
  );
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const API_KEY = process.env.PUENTE_API_KEY ?? "";
  if (!API_KEY) {
    return NextResponse.json(
      { ok: false, error: "PUENTE_API_KEY is not configured on the frontend server." },
      { status: 503 },
    );
  }

  const contentType = req.headers.get("content-type");
  if (contentType?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return NextResponse.json(
      { ok: false, error: "Content-Type must be application/json" },
      { status: 415 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
    if (body === null || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { ok: false, error: "Request body must be a JSON object" },
        { status: 400 },
      );
    }
  } catch {
    return NextResponse.json({ ok: false, error: "Request body must be JSON" }, { status: 400 });
  }

  try {
    const upstream = await fetch(
      `${backendUrl()}/api/bridge/${encodeURIComponent(params.id)}/link-onchain`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": API_KEY },
        body: JSON.stringify(body),
        cache: "no-store",
      },
    );

    const data = (await upstream.json().catch(() => null)) as unknown;
    if (data === null) {
      return NextResponse.json(
        { ok: false, error: `Backend returned a non-JSON response (HTTP ${upstream.status})` },
        { status: 502 },
      );
    }
    return NextResponse.json(data, { status: upstream.status });
  } catch {
    // Not forwarded: Node fetch errors embed the internal backend URL.
    return NextResponse.json(
      { ok: false, error: "Could not reach the Puente backend." },
      { status: 502 },
    );
  }
}
