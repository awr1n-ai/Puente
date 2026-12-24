const BASE_URL = process.env.PUENTE_API_URL || 'https://puente-production-795b5cac.up.railway.app';
const API_KEY = process.env.PUENTE_API_KEY || '';
const TEST_ADDR = 'GC4FBLJRP5PVOPY72VXHWSO3A5VMQHFOORIZF2UE6VI6FISOOJ6EFAUC';

async function check(label, fn) {
  try {
    const detail = await fn();
    console.log(`[PASS] ${label}${detail ? ` -> ${detail}` : ''}`);
  } catch (err) {
    console.error(`[FAIL] ${label} -> ${err.message}`);
    process.exitCode = 1;
  }
}

async function run() {
  console.log(`Running Puente live demo check against ${BASE_URL}\n`);

  await check('GET /api/health', async () => {
    const res = await fetch(`${BASE_URL}/api/health`);
    const data = await res.json();
    if (!res.ok || !(data.ok || data.status === "ok")) throw new Error(`Status ${res.status}`);
    return `status=${res.status}`;
  });

  await check('POST /api/gaian/quote', async () => {
    const res = await fetch(`${BASE_URL}/api/gaian/quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: 10, currency: 'INR', asset_code: 'USDC' }),
    });
    const data = await res.json();
    if (!res.ok || !(data.ok || data.status === "ok")) throw new Error(`Status ${res.status}`);
    return `source=${data.source}, quote_id=${data.quote?.quote_id}`;
  });

  await check('POST /api/bridge/create (no key -> 401)', async () => {
    const res = await fetch(`${BASE_URL}/api/bridge/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
    return '401 blocked';
  });

  await check('POST /api/wallet/relay (public -> 503)', async () => {
    const res = await fetch(`${BASE_URL}/api/wallet/relay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (res.status !== 503) throw new Error(`Expected 503, got ${res.status}`);
    return '503 disabled';
  });

  if (API_KEY) {
    await check('POST /api/bridge/create + GET /api/bridge/:id (authenticated)', async () => {
      const createRes = await fetch(`${BASE_URL}/api/bridge/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': API_KEY },
        body: JSON.stringify({
          sender_address: TEST_ADDR,
          recipient_address: TEST_ADDR,
          amount: 1.25,
          asset_code: 'USDC',
        }),
      });
      const created = await createRes.json();
      if (!createRes.ok || !created.ok || !created.bridge?.id) {
        throw new Error(`Create failed (${createRes.status})`);
      }
      const getRes = await fetch(`${BASE_URL}/api/bridge/${created.bridge.id}`);
      const fetched = await getRes.json();
      if (!getRes.ok || !fetched.ok) throw new Error(`Lookup failed (${getRes.status})`);
      return `bridge_id=${created.bridge.id}`;
    });
  } else {
    console.log('[SKIP] Authenticated bridge test (set PUENTE_API_KEY to run)');
  }

  await check('GET /api/transactions', async () => {
    const res = await fetch(`${BASE_URL}/api/transactions`);
    const data = await res.json();
    if (!res.ok || !(data.ok || data.status === "ok")) throw new Error(`Status ${res.status}`);
    return `count=${data.transactions?.length ?? 0}`;
  });
}

run();
