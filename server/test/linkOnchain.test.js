// Tests for POST /api/bridge/:id/link-onchain.
//
// The threat this guards against: a browser supplies a transaction hash and
// the backend writes whatever it finds as the record's on-chain bridge id.
// Both Supabase and the chain-facing service are mocked, so no network is
// touched and nothing is signed or submitted.

const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");

const SENDER = "GAM2NCUTORBSS5IBZUEDXSUV3A6OPHCWRUGCPJJVPUDG34QQRK5ZA5OK";
const RECIPIENT = "GBM7FMMKPIL62E6H6SQFC2DA3AJOUSHIHBSRAPFGF67EXTCPBSQLGTQM";
const HASH = "a33fd5bf4dbbfffd15f6526338a3192438180aafe7ba444a77f686edbcf44056";
const OTHER_HASH = "5d7c8418935553ee6a4edf5b678798c91e3721476ed66ad5ee19d8422c0a69d4";
const CONTRACT = "CBMB2OCWSTAWBQ62AQ2MOE7QPPP22RTMETVB5E5DE6KIDUFA4U7UOS76";

// ---- Mock state --------------------------------------------------------

const db = { row: null, duplicates: [], updated: null, updateCalls: 0 };
let verifyResult;

// Minimal chainable stand-in for the Supabase query builder.
function makeSupabase() {
  return {
    from() {
      const q = {
        _mode: null,
        _select: null,
        select(cols) {
          q._select = cols;
          if (q._mode !== "update") q._mode = "select";
          return q;
        },
        update(payload) {
          q._mode = "update";
          q._payload = payload;
          db.updateCalls += 1;
          return q;
        },
        eq(column) {
          q._column = column;
          // The duplicate-reuse probe filters on the metadata JSON path and
          // is awaited directly without .single().
          if (q._mode === "select" && column.startsWith("metadata->>")) {
            return Promise.resolve({ data: db.duplicates, error: null });
          }
          return q;
        },
        single() {
          if (q._mode === "update") {
            db.updated = { ...db.row, ...q._payload };
            return Promise.resolve({ data: db.updated, error: null });
          }
          return Promise.resolve(
            db.row
              ? { data: db.row, error: null }
              : { data: null, error: { message: "No bridge record found" } },
          );
        },
      };
      return q;
    },
  };
}

const supabasePath = require.resolve("../src/config/supabase");
require.cache[supabasePath] = {
  id: supabasePath,
  filename: supabasePath,
  loaded: true,
  exports: {
    getSupabase: () => makeSupabase(),
    isSupabaseConfigured: () => true,
    resetSupabaseClient: () => {},
  },
};

const pvPath = require.resolve("../src/services/purposeVault");
require.cache[pvPath] = {
  id: pvPath,
  filename: pvPath,
  loaded: true,
  exports: {
    CONTRACT_ID: CONTRACT,
    ContractCallError: class ContractCallError extends Error {},
    verifyCreateBridgeTransaction: async () => verifyResult,
    getTransaction: async () => ({ status: "SUCCESS" }),
  },
};

const bridgeRouter = require("../src/routes/bridge");

// ---- Server ------------------------------------------------------------

let server;
let baseUrl;

test.before(async () => {
  const app = express();
  app.use(express.json());
  app.use("/api/bridge", bridgeRouter);
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test.beforeEach(() => {
  db.row = {
    id: "3f2c1a4e-9b7d-4c21-8f3a-1d2e3f4a5b6c",
    sender_address: SENDER,
    recipient_address: RECIPIENT,
    metadata: {},
    status: "pending",
  };
  db.duplicates = [];
  db.updated = null;
  db.updateCalls = 0;

  verifyResult = {
    ok: true,
    status: "SUCCESS",
    hash: HASH,
    ledger: 6283304,
    contract_id: CONTRACT,
    function_name: "create_bridge",
    bridge_id: "1",
    sender: SENDER,
    recipient: RECIPIENT,
  };
});

async function link(id, body) {
  const res = await fetch(`${baseUrl}/api/bridge/${id}/link-onchain`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

const ID = "3f2c1a4e-9b7d-4c21-8f3a-1d2e3f4a5b6c";

// ---- Happy path --------------------------------------------------------

test("links a verified create_bridge transaction", async () => {
  const { status, body } = await link(ID, { tx_hash: HASH });

  assert.equal(status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.onchain_bridge_id, "1");
  assert.equal(body.already_linked, false);
  // The id written is the one the transaction returned, not anything supplied.
  assert.equal(db.updated.metadata.onchain_bridge_id, "1");
  assert.equal(db.updated.metadata.onchain_tx_hash, HASH);
  assert.equal(db.updated.status, "active");
});

test("a client-supplied bridge id is ignored entirely", async () => {
  const { status, body } = await link(ID, { tx_hash: HASH, onchain_bridge_id: "9999" });

  assert.equal(status, 200);
  assert.equal(body.onchain_bridge_id, "1", "must come from the transaction, not the body");
  assert.equal(db.updated.metadata.onchain_bridge_id, "1");
});

// ---- Input validation --------------------------------------------------

test("rejects a malformed transaction hash without touching the chain", async () => {
  for (const bad of ["abc", "", null, 12345, HASH.slice(0, 32)]) {
    const { status } = await link(ID, { tx_hash: bad });
    assert.equal(status, 400, `expected rejection of ${String(bad)}`);
  }
  assert.equal(db.updateCalls, 0);
});

// ---- The core security case -------------------------------------------

test("rejects a transaction that invoked a different contract function", async () => {
  // request_spend also returns a u64, so "SUCCESS + integer" is not enough.
  verifyResult = {
    ok: false,
    status: "SUCCESS",
    reason: 'That transaction invoked "request_spend", not "create_bridge".',
  };

  const { status, body } = await link(ID, { tx_hash: HASH });

  assert.equal(status, 422);
  assert.match(body.error, /not "create_bridge"/);
  assert.equal(db.updateCalls, 0, "nothing may be written");
});

test("rejects a transaction against a different contract", async () => {
  verifyResult = {
    ok: false,
    status: "SUCCESS",
    reason: "That transaction invoked contract COTHER..., not the deployed PurposeVault.",
  };

  const { status } = await link(ID, { tx_hash: HASH });
  assert.equal(status, 422);
  assert.equal(db.updateCalls, 0);
});

test("an unconfirmed transaction is a retryable 409, not a write", async () => {
  verifyResult = { ok: false, status: "NOT_FOUND", reason: "Transaction was not found." };

  const { status } = await link(ID, { tx_hash: HASH });
  assert.equal(status, 409);
  assert.equal(db.updateCalls, 0);
});

test("an RPC outage is a 502, not a contract or validation error", async () => {
  verifyResult = { ok: false, rpc: true, reason: "Soroban RPC could not be reached." };

  const { status } = await link(ID, { tx_hash: HASH });
  assert.equal(status, 502);
  assert.equal(db.updateCalls, 0);
});

// ---- Intent cross-checks -----------------------------------------------

test("refuses when the transaction sender does not match the record", async () => {
  verifyResult.sender = RECIPIENT; // someone else's transaction

  const { status, body } = await link(ID, { tx_hash: HASH });

  assert.equal(status, 422);
  assert.match(body.error, /sender/i);
  assert.equal(db.updateCalls, 0);
});

test("refuses when the transaction recipient does not match the record", async () => {
  verifyResult.recipient = SENDER;

  const { status, body } = await link(ID, { tx_hash: HASH });

  assert.equal(status, 422);
  assert.match(body.error, /recipient/i);
  assert.equal(db.updateCalls, 0);
});

// ---- Idempotency and overwrite protection ------------------------------

test("relinking the same transaction is idempotent and writes nothing", async () => {
  db.row.metadata = { onchain_bridge_id: "1", onchain_tx_hash: HASH };

  const { status, body } = await link(ID, { tx_hash: HASH });

  assert.equal(status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.already_linked, true);
  assert.equal(body.onchain_bridge_id, "1");
  assert.equal(db.updateCalls, 0, "an idempotent retry must not rewrite");
});

test("is case-insensitive about the stored hash when retrying", async () => {
  db.row.metadata = { onchain_bridge_id: "1", onchain_tx_hash: HASH.toUpperCase() };

  const { status, body } = await link(ID, { tx_hash: HASH.toLowerCase() });
  assert.equal(status, 200);
  assert.equal(body.already_linked, true);
});

test("refuses to overwrite a linked record with a different transaction", async () => {
  db.row.metadata = { onchain_bridge_id: "1", onchain_tx_hash: HASH };

  const { status, body } = await link(ID, { tx_hash: OTHER_HASH });

  assert.equal(status, 409);
  assert.match(body.error, /already linked/i);
  assert.equal(body.onchain_bridge_id, "1");
  assert.equal(db.updateCalls, 0);
});

test("refuses to reuse one transaction across two bridge records", async () => {
  db.duplicates = [{ id: "some-other-record-uuid" }];

  const { status, body } = await link(ID, { tx_hash: HASH });

  assert.equal(status, 409);
  assert.match(body.error, /already linked to a different bridge record/i);
  assert.equal(db.updateCalls, 0);
});

test("its own record appearing in the duplicate probe is not a conflict", async () => {
  db.duplicates = [{ id: ID }];

  const { status } = await link(ID, { tx_hash: HASH });
  assert.equal(status, 200);
});

// ---- Missing record ----------------------------------------------------

test("returns 404 when the bridge record does not exist", async () => {
  db.row = null;

  const { status } = await link("00000000-0000-0000-0000-000000000000", { tx_hash: HASH });
  assert.equal(status, 404);
  assert.equal(db.updateCalls, 0);
});
