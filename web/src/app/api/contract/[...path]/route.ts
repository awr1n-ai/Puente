import { NextRequest, NextResponse } from "next/server";

/**
 * Same-origin proxy for the backend's `/api/contract` endpoints.
 *
 * The browser calls this route; this route calls Express and attaches
 * PUENTE_API_KEY. The key is read from a server-side-only environment
 * variable and is never sent to the browser, never inlined into the bundle,
 * and never exposed through a NEXT_PUBLIC_ variable.
 *
 * This is NOT a blanket relay. Only the paths below are forwarded, so the
 * proxy cannot be used to reach arbitrary protected backend routes. Anything
 * else gets a 404 without ever touching the backend.
 */

/**
 * Backend base URL.
 *
 * Read BACKEND_API_BASE_URL first: `NEXT_PUBLIC_*` variables are statically
 * inlined at BUILD time, even inside server code, so a NEXT_PUBLIC_ value
 * cannot be changed per-deployment at runtime. A server-only variable can.
 */
function backendUrl(): string {
  return (
    process.env.BACKEND_API_BASE_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    "https://puente-production-795b5cac.up.railway.app"
  );
}

function apiKey(): string {
  return process.env.PUENTE_API_KEY ?? "";
}

/** Read-only contract endpoints. Public on the backend; no key attached. */
const ALLOWED_GET: RegExp[] = [
  /^info$/,
  /^bridge\/\d+$/,
  /^bridge\/\d+\/bucket\/\d+\/quote-local$/,
  /^transaction\/[0-9a-f]{64}$/i,
];

/**
 * Mutating endpoints. These only ever BUILD an unsigned transaction or SUBMIT
 * one the user's wallet already signed — this proxy can never move funds on
 * its own, because the backend holds no user keys.
 */
const ALLOWED_POST: RegExp[] = [
  /^bridge\/build-create$/,
  /^bridge\/\d+\/build-spend$/,
  /^bridge\/\d+\/build-request-spend$/,
  /^bridge\/\d+\/build-approve-spend$/,
  /^bridge\/\d+\/build-set-allowlist$/,
  /^bridge\/\d+\/build-reclaim$/,
  /^submit$/,
];

function resolvePath(params: { path?: string[] }): string {
  return (params.path ?? []).join("/");
}

function notAllowed(path: string) {
  return NextResponse.json(
    { ok: false, error: `Not a proxied contract endpoint: ${path}` },
    { status: 404 },
  );
}

async function forward(path: string, init: RequestInit, withKey: boolean): Promise<NextResponse> {
  const key = apiKey();
  if (withKey && !key) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "PUENTE_API_KEY is not configured on the frontend server, so protected contract endpoints cannot be reached.",
      },
      { status: 503 },
    );
  }

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (withKey) headers["x-api-key"] = key;

  try {
    const upstream = await fetch(`${backendUrl()}/api/contract/${path}`, {
      ...init,
      headers,
      cache: "no-store",
    });

    const data = (await upstream.json().catch(() => null)) as unknown;
    if (data === null) {
      return NextResponse.json(
        { ok: false, error: `Backend returned a non-JSON response (HTTP ${upstream.status})` },
        { status: 502 },
      );
    }

    // Pass the backend's status through unchanged: 400 validation, 422
    // contract rejection and 502 RPC failure must stay distinguishable.
    return NextResponse.json(data, { status: upstream.status });
  } catch {
    // Deliberately does NOT forward the underlying error. Node's fetch errors
    // embed the request URL, which would leak BACKEND_API_BASE_URL (an
    // internal address) to the browser. The real cause is logged server-side.
    return NextResponse.json(
      {
        ok: false,
        error: "Could not reach the Puente backend.",
        detail: "The backend is unreachable or returned an invalid response.",
      },
      { status: 502 },
    );
  }
}

/** Reject anything that is not declared as JSON. */
function hasJsonContentType(req: NextRequest): boolean {
  const header = req.headers.get("content-type");
  return (
    typeof header === "string" && header.split(";")[0].trim().toLowerCase() === "application/json"
  );
}

export async function GET(_req: NextRequest, { params }: { params: { path?: string[] } }) {
  const path = resolvePath(params);
  if (!ALLOWED_GET.some((re) => re.test(path))) return notAllowed(path);
  return forward(path, { method: "GET" }, false);
}

export async function POST(req: NextRequest, { params }: { params: { path?: string[] } }) {
  const path = resolvePath(params);
  if (!ALLOWED_POST.some((re) => re.test(path))) return notAllowed(path);

  if (!hasJsonContentType(req)) {
    return NextResponse.json(
      { ok: false, error: "Content-Type must be application/json" },
      { status: 415 },
    );
  }

  let body: string;
  try {
    const parsed: unknown = await req.json();
    // Only a JSON object is a valid payload for these endpoints; an array or
    // a bare scalar is rejected here rather than confusing the backend.
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json(
        { ok: false, error: "Request body must be a JSON object" },
        { status: 400 },
      );
    }
    body = JSON.stringify(parsed);
  } catch {
    return NextResponse.json({ ok: false, error: "Request body must be JSON" }, { status: 400 });
  }

  return forward(path, { method: "POST", body }, true);
}
