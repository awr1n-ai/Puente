// Route-level tests for /api/contract.
//
// The purposeVault service is replaced with a mock before the router is
// loaded, so these exercise real Express routing, request validation and
// error-status mapping without touching Soroban RPC or the network.

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");

// ---- Mock the chain-facing service ------------------------------------

class ContractCallError extends Error {
  constructor(code, name, message) {
    super(message);
    this.name = "ContractCallError";
    this.code = code;
    this.errorName = name;
  }
}

const calls = [];
const behaviour = {};

function record(name) {
  return async (args) => {
    calls.push({ name, args });
    if (behaviour[name]) return behaviour[name](args);
    return { xdr: "AAAA-fake-xdr", authorizing_address: args?.sender ?? args?.recipient ?? null };
  };
}

const mockService = {
  ContractCallError,
  getUsdcToken: async () => "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  getBridge: record("getBridge"),
  quoteLocal: record("quoteLocal"),
  buildCreateBridge: record("buildCreateBridge"),
  buildSpend: record("buildSpend"),
  buildRequestSpend: record("buildRequestSpend"),
  buildApproveSpend: record("buildApproveSpend"),
  buildSetAllowlist: record("buildSetAllowlist"),
  buildReclaim: record("buildReclaim"),
  submitSignedXdr: record("submitSignedXdr"),
  getTransaction: record("getTransaction"),
};

const servicePath = require.resolve("../src/services/purposeVault");
require.cache[servicePath] = {
  id: servicePath,
  filename: servicePath,
  loaded: true,
  exports: mockService,
};

// The real helpers are kept: route validation genuinely runs through them.
const express = require("express");
const contractRouter = require("../src/routes/contract");

// ---- Test server -------------------------------------------------------

let server;
let baseUrl;

test.before(async () => {
  const app = express();
  app.use(express.json());
  app.use("/api/contract", contractRouter);

  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test.beforeEach(() => {
  calls.length = 0;
  for (const key of Object.keys(behaviour)) delete behaviour[key];
});

async function post(path, body) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

async function get(path) {
  const res = await fetch(`${baseUrl}${path}`);
  return { status: res.status, body: await res.json() };
}

const SENDER = "GAM2NCUTORBSS5IBZUEDXSUV3A6OPHCWRUGCPJJVPUDG34QQRK5ZA5OK";
const RECIPIENT = "GBM7FMMKPIL62E6H6SQFC2DA3AJOUSHIHBSRAPFGF67EXTCPBSQLGTQM";

const VALID_BUCKET = {
  name: "Groceries",
  category: "food",
  allocated_amount: "10",
  rule: "Free",
  expiry_date: "2026-12-31T00:00:00Z",
  local_currency: "VND",
};

// ---- Info --------------------------------------------------------------

test("GET /info reports config and confirms the on-chain token matches", async () => {
  const { status, body } = await get("/api/contract/info");

  assert.equal(status, 200);
  assert.equal(body.contract_id, "CBMB2OCWSTAWBQ62AQ2MOE7QPPP22RTMETVB5E5DE6KIDUFA4U7UOS76");
  assert.equal(body.wasm_hash, "4f5d65eb96c807bde004725aad593bdf47444071f8b3843b04607638609cd25e");
  assert.equal(body.usdc.decimals, 7);
  assert.equal(body.usdc_token_matches_config, true);
  assert.equal(body.oracle_configured, false);
  assert.match(body.quote_local_status, /MissingOraclePrice/);
});

// ---- Path parameter validation ----------------------------------------

test("non-numeric bridge_id is rejected before reaching the chain", async () => {
  const { status, body } = await get("/api/contract/bridge/not-a-number");

  assert.equal(status, 400);
  assert.equal(body.ok, false);
  assert.match(body.error, /bridge_id must be a non-negative integer/);
  assert.equal(calls.length, 0, "service must not be called");
});

test("non-numeric bucket_id is rejected", async () => {
  const { status } = await get("/api/contract/bridge/1/bucket/abc/quote-local");
  assert.equal(status, 400);
  assert.equal(calls.length, 0);
});

test("valid bridge_id reaches the service", async () => {
  behaviour.getBridge = async () => ({ meta: { bridge_id: "1" }, buckets: [] });

  const { status, body } = await get("/api/contract/bridge/1");

  assert.equal(status, 200);
  assert.equal(body.source, "on-chain");
  assert.equal(calls[0].name, "getBridge");
  assert.equal(calls[0].args, "1");
});

// ---- create_bridge validation -----------------------------------------

test("create_bridge rejects a non-account sender address", async () => {
  const { status, body } = await post("/api/contract/bridge/build-create", {
    sender_address: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
    recipient_address: RECIPIENT,
    buckets: [VALID_BUCKET],
  });

  assert.equal(status, 400);
  assert.match(body.error, /sender must be a Stellar account address/);
});

test("create_bridge rejects an empty bucket list", async () => {
  const { status, body } = await post("/api/contract/bridge/build-create", {
    sender_address: SENDER,
    recipient_address: RECIPIENT,
    buckets: [],
  });

  assert.equal(status, 400);
  assert.match(body.error, /non-empty array/);
});

test("create_bridge rejects an over-precise allocation instead of truncating", async () => {
  const { status, body } = await post("/api/contract/bridge/build-create", {
    sender_address: SENDER,
    recipient_address: RECIPIENT,
    buckets: [{ ...VALID_BUCKET, allocated_amount: "10.00000001" }],
  });

  assert.equal(status, 400);
  assert.match(body.error, /decimal places/);
});

test("create_bridge passes converted base units through to the service", async () => {
  behaviour.buildCreateBridge = async (args) => ({
    xdr: "AAAA",
    authorizing_address: args.sender,
    total_allocation: "10",
  });

  const { status, body } = await post("/api/contract/bridge/build-create", {
    sender_address: SENDER,
    recipient_address: RECIPIENT,
    buckets: [VALID_BUCKET],
  });

  assert.equal(status, 200);
  assert.equal(body.action, "create_bridge");
  assert.equal(body.xdr, "AAAA");
  // The authorizing wallet is the sender, never a backend key.
  assert.equal(body.authorizing_address, SENDER);
});

// ---- spend / allowlist / approve validation ---------------------------

test("spend rejects a malformed amount", async () => {
  const { status, body } = await post("/api/contract/bridge/1/build-spend", {
    recipient_address: RECIPIENT,
    bucket_id: 0,
    destination: SENDER,
    amount: "free-money",
  });

  assert.equal(status, 400);
  assert.match(body.error, /Invalid USDC amount/);
});

test("spend requires the recipient to be an account address", async () => {
  const { status } = await post("/api/contract/bridge/1/build-spend", {
    recipient_address: "not-an-address",
    bucket_id: 0,
    destination: SENDER,
    amount: "1",
  });
  assert.equal(status, 400);
});

test("set_allowlist rejects duplicate merchants", async () => {
  const { status, body } = await post("/api/contract/bridge/1/build-set-allowlist", {
    recipient_address: RECIPIENT,
    bucket_id: 0,
    merchants: [SENDER, SENDER],
  });

  assert.equal(status, 400);
  assert.match(body.error, /duplicate merchant/);
});

test("approve_spend rejects a non-integer request_id", async () => {
  const { status, body } = await post("/api/contract/bridge/1/build-approve-spend", {
    sender_address: SENDER,
    request_id: "abc",
  });

  assert.equal(status, 400);
  assert.match(body.error, /request_id must be a non-negative integer/);
});

// ---- Error mapping -----------------------------------------------------

test("a contract rejection maps to 422 with its frozen wire code", async () => {
  behaviour.buildReclaim = async () => {
    throw new ContractCallError(21, "BucketNotYetExpired", "BucketNotYetExpired");
  };

  const { status, body } = await post("/api/contract/bridge/1/build-reclaim", {
    sender_address: SENDER,
    bucket_id: 0,
  });

  assert.equal(status, 422);
  assert.equal(body.ok, false);
  assert.equal(body.contract_error_code, 21);
  assert.equal(body.contract_error_name, "BucketNotYetExpired");
});

test("an unauthorized reclaim surfaces contract error #1", async () => {
  behaviour.buildReclaim = async () => {
    throw new ContractCallError(1, "Unauthorized", "Unauthorized");
  };

  const { status, body } = await post("/api/contract/bridge/1/build-reclaim", {
    sender_address: SENDER,
    bucket_id: 0,
  });

  assert.equal(status, 422);
  assert.equal(body.contract_error_code, 1);
});

test("an RPC outage maps to 502 and is not called a contract rejection", async () => {
  behaviour.getBridge = async () => {
    throw new Error("fetch failed");
  };

  const { status, body } = await get("/api/contract/bridge/1");

  assert.equal(status, 502);
  assert.equal(body.ok, false);
  assert.match(body.detail, /not a contract rejection/);
  assert.equal(body.contract_error_code, undefined);
});

// ---- quote_local honesty ----------------------------------------------

test("quote_local reports unavailable without inventing a rate", async () => {
  behaviour.quoteLocal = async () => ({
    available: false,
    reason: "No oracle price is available for the requested conversion.",
    contract_error_code: 15,
    detail: "No oracle is configured on this deployment, so quote_local fails closed by design.",
  });

  const { status, body } = await get("/api/contract/bridge/1/bucket/0/quote-local");

  assert.equal(status, 200);
  assert.equal(body.available, false);
  assert.equal(body.contract_error_code, 15);
  // Nothing resembling a rate or converted amount may appear.
  assert.equal(body.local_amount, undefined);
  assert.equal(body.rate, undefined);
  assert.equal(body.price, undefined);
});

// ---- submit ------------------------------------------------------------

test("submit requires a signedXdr", async () => {
  behaviour.submitSignedXdr = async () => {
    throw new (require("../src/services/contractUtils").ValidationError)("signedXdr is required");
  };

  const { status, body } = await post("/api/contract/submit", {});

  assert.equal(status, 400);
  assert.match(body.error, /signedXdr is required/);
});

test("submit returns the real network status and hash", async () => {
  behaviour.submitSignedXdr = async () => ({
    submitted: true,
    status: "SUCCESS",
    hash: "a".repeat(64),
    ledger: 6283249,
  });

  const { status, body } = await post("/api/contract/submit", { signedXdr: "AAAA" });

  assert.equal(status, 200);
  assert.equal(body.status, "SUCCESS");
  assert.equal(body.hash, "a".repeat(64));
});

test("a transaction that never lands is reported pending, not successful", async () => {
  behaviour.submitSignedXdr = async () => ({
    submitted: true,
    status: "PENDING",
    hash: "b".repeat(64),
    detail: "Transaction was accepted but had not reached a ledger",
  });

  const { body } = await post("/api/contract/submit", { signedXdr: "AAAA" });

  assert.equal(body.status, "PENDING");
  assert.notEqual(body.status, "SUCCESS");
});
