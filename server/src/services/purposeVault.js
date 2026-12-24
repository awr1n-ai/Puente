// Real PurposeVault contract integration.
//
// TRUST MODEL — read this before changing anything here.
//
// The contract authorizes every mutating call twice: `require_auth()` on a
// supplied address, AND a check that the supplied address matches the bridge's
// stored sender/recipient. The backend therefore CANNOT act for a user, and
// deliberately holds no user keys. The flow is:
//
//   1. backend builds + simulates the call and returns an UNSIGNED XDR
//   2. the user's wallet (Freighter) signs it in their browser
//   3. the signed XDR comes back and the backend submits and polls it
//
// The authorizing address is always the transaction's source account, so the
// envelope signature covers the contract's auth entry. `buildUnsigned` asserts
// this by refusing to return a transaction that still needs somebody else's
// signature. RELAYER_SECRET_KEY, where configured, is only ever used to
// fee-bump an already-user-signed transaction — a fee bump cannot alter the
// inner operations or impersonate the inner signer.
//
// @puente/bindings and @stellar/stellar-sdk are both ESM; /server is
// CommonJS, so they are reached via dynamic import() — the pattern already
// used by routes/wallet.js and routes/escrow.js.

const {
  NETWORK_PASSPHRASE,
  SOROBAN_RPC_URL,
  PURPOSE_VAULT_CONTRACT_ID,
  READ_SOURCE_PUBLIC_KEY,
} = require("../config/contract");

// NOTE ON VALIDATION: every `build*` function below expects arguments that
// have ALREADY been validated and converted by routes/contract.js — addresses
// checked, amounts turned into i128 base-unit BigInts, buckets turned into
// contract BucketInputs. Validation lives at the request boundary so a bad
// request is rejected before any simulation work, and so it is unit-testable
// without an RPC endpoint. Do not call these directly with raw user input.
const {
  ValidationError,
  bucketWarnings,
  totalAllocation,
  extractContractErrorCode,
  jsonSafe,
  fromContractRule,
  baseUnitsToUsdc,
} = require("./contractUtils");

/** Raised when the contract itself rejected the call. Carries the wire code. */
class ContractCallError extends Error {
  constructor(code, name, message) {
    super(message);
    this.name = "ContractCallError";
    this.code = code;
    this.errorName = name;
  }
}

let bindingsPromise;
let sdkPromise;

function loadBindings() {
  bindingsPromise = bindingsPromise || import("@puente/bindings");
  return bindingsPromise;
}

function loadSdk() {
  sdkPromise = sdkPromise || import("@stellar/stellar-sdk");
  return sdkPromise;
}

/**
 * Build a contract client bound to `publicKey`.
 *
 * `publicKey` is the simulation source account only. No signer is attached:
 * this process cannot sign for anybody.
 */
async function makeClient(publicKey) {
  const { Client, ContractError } = await loadBindings();
  return new Client({
    contractId: PURPOSE_VAULT_CONTRACT_ID,
    networkPassphrase: NETWORK_PASSPHRASE,
    rpcUrl: SOROBAN_RPC_URL,
    publicKey,
    errorTypes: ContractError,
  });
}

/**
 * Index of the contract's error enum, read out of the embedded spec.
 *
 * The SDK surfaces a failed `Result` as a bare `{ message }` carrying the
 * error variant's DOC TEXT, with the numeric code dropped — this holds whether
 * or not `errorTypes` is supplied. The contract spec is the only authority
 * that relates doc text, variant name and wire code, so the mapping is derived
 * from it at runtime rather than being duplicated here. Nothing about error
 * codes 1-21 is hard-coded in this file.
 */
let errorIndexPromise;

function loadErrorIndex() {
  errorIndexPromise =
    errorIndexPromise ||
    (async () => {
      const byDoc = new Map();
      const byCode = new Map();

      try {
        const client = await makeClient(READ_SOURCE_PUBLIC_KEY);
        const entry = client.spec?.entries?.find((e) =>
          /UdtErrorEnum/i.test(e?.constructor?.name ?? ""),
        );

        for (const c of entry?.udtErrorEnumV0?.cases ?? []) {
          const code = Number(c.value);
          byCode.set(code, String(c.name));
          byDoc.set(String(c.doc).trim(), code);
        }
      } catch {
        // Leave the index empty; callers degrade to a null code rather than
        // reporting a wrong one.
      }

      return { byDoc, byCode };
    })();

  return errorIndexPromise;
}

/** Map a contract error code to its frozen wire name. */
async function describeCode(code) {
  const { byCode } = await loadErrorIndex();
  return byCode.get(Number(code)) ?? `Unknown contract error #${code}`;
}

/** Recover the wire code from the doc text the SDK handed back. */
async function codeFromMessage(message) {
  if (!message) return null;
  const { byDoc } = await loadErrorIndex();
  return byDoc.get(String(message).trim()) ?? null;
}

/**
 * Normalise anything thrown or returned by a contract call into either a
 * ContractCallError (the contract rejected us) or a rethrow (infrastructure
 * failed). Never conflate the two — a dead RPC is not a contract rejection.
 */
async function toContractError(err) {
  const message = err?.message ?? String(err);
  const code = extractContractErrorCode(err) ?? (await codeFromMessage(message));
  if (code === null) return null;
  const name = await describeCode(code);
  return new ContractCallError(code, name, name);
}

/** Unwrap an SDK `Result`, converting Err into ContractCallError. */
async function unwrapResult(result) {
  if (result && typeof result.isOk === "function") {
    if (result.isOk()) return result.unwrap();

    const errValue = result.unwrapErr();
    const message = (errValue && errValue.message) || String(errValue);
    const code = extractContractErrorCode(errValue) ?? (await codeFromMessage(message));
    const name = code === null ? null : await describeCode(code);
    throw new ContractCallError(code, name, message);
  }
  return result;
}

async function runRead(fn) {
  try {
    const tx = await fn();
    return await unwrapResult(tx.result);
  } catch (err) {
    if (err instanceof ContractCallError) throw err;
    const mapped = await toContractError(err);
    if (mapped) throw mapped;
    throw err;
  }
}

// ---- Read-only calls ---------------------------------------------------
// These are pure simulations. They never sign, submit, or move funds, and
// they return genuine on-chain state.

async function getUsdcToken() {
  const client = await makeClient(READ_SOURCE_PUBLIC_KEY);
  return runRead(() => client.usdc_token());
}

/** Fetch a bridge and all of its buckets as the chain currently holds them. */
async function getBridge(bridgeId) {
  const client = await makeClient(READ_SOURCE_PUBLIC_KEY);
  const bridge = await runRead(() => client.get_bridge({ bridge_id: BigInt(bridgeId) }));

  return {
    meta: {
      bridge_id: bridge.meta.bridge_id.toString(),
      bucket_count: bridge.meta.bucket_count,
      created_at: bridge.meta.created_at.toString(),
      sender: bridge.meta.sender,
      recipient: bridge.meta.recipient,
      token: bridge.meta.token,
    },
    buckets: bridge.buckets.map((b) => ({
      bucket_id: b.bucket_id,
      name: b.name,
      category: b.category,
      rule: fromContractRule(b.rule),
      local_currency: b.local_currency,
      merchant_allowlist: b.merchant_allowlist,
      reclaimed: b.reclaimed,
      // Soroban `Option::None` decodes as null here, not undefined, so both
      // must be treated as "unset" — `=== undefined` alone silently throws.
      expiry: b.expiry == null ? null : b.expiry.toString(),
      daily_limit: b.daily_limit == null ? null : baseUnitsToUsdc(b.daily_limit),
      daily_spent: baseUnitsToUsdc(b.daily_spent),
      daily_window_start: b.daily_window_start.toString(),
      // Amounts are reported in both forms: base units are what the contract
      // actually stores, the decimal string is for display. No floats.
      allocated: baseUnitsToUsdc(b.allocated),
      remaining: baseUnitsToUsdc(b.remaining),
      spent_total: baseUnitsToUsdc(b.spent_total),
      reclaimed_total: baseUnitsToUsdc(b.reclaimed_total),
      base_units: {
        allocated: b.allocated.toString(),
        remaining: b.remaining.toString(),
        spent_total: b.spent_total.toString(),
        reclaimed_total: b.reclaimed_total.toString(),
      },
      // The contract enforces this on every mutating path; re-checking it
      // here turns a silent accounting bug into a visible one.
      invariant_holds: b.allocated === b.remaining + b.spent_total + b.reclaimed_total,
    })),
  };
}

/**
 * Ask the contract for a local-currency quote.
 *
 * This deployment has no oracle configured, so the contract fails closed with
 * #15 MissingOraclePrice every time. That is reported as an honest
 * "unavailable" — a rate is never invented here or anywhere downstream.
 */
async function quoteLocal(bridgeId, bucketId) {
  const client = await makeClient(READ_SOURCE_PUBLIC_KEY);
  try {
    const quote = await runRead(() =>
      client.quote_local({ bridge_id: BigInt(bridgeId), bucket_id: Number(bucketId) }),
    );
    return { available: true, quote: jsonSafe(quote) };
  } catch (err) {
    if (
      err instanceof ContractCallError &&
      (err.code === 15 || err.code === 16 || err.code === 20)
    ) {
      return {
        available: false,
        reason: err.message,
        contract_error_code: err.code,
        detail:
          "No oracle is configured on this deployment, so quote_local fails closed by design. No FX rate is substituted.",
      };
    }
    throw err;
  }
}

// ---- Unsigned transaction building -------------------------------------

/**
 * Simulate `fn` and hand back an unsigned XDR for the user's wallet.
 *
 * Refuses to return a transaction that `needsNonInvokerSigningBy` reports as
 * needing another party's signature: in that case an envelope signature alone
 * would not satisfy the contract's auth entry, and submitting it would fail
 * on-chain after the user had already signed.
 */
async function buildUnsigned(authorizingAddress, fn, { label }) {
  let tx;
  try {
    tx = await fn(await makeClient(authorizingAddress));
  } catch (err) {
    const mapped = await toContractError(err);
    if (mapped) throw mapped;
    throw err;
  }

  // Surface a contract rejection now, during simulation, rather than letting
  // the user sign something that is already known to fail.
  let simulated;
  try {
    simulated = await unwrapResult(tx.result);
  } catch (err) {
    if (err instanceof ContractCallError) throw err;
    throw err;
  }

  const outstanding = tx.needsNonInvokerSigningBy();
  if (Array.isArray(outstanding) && outstanding.length > 0) {
    throw new ValidationError(
      `${label} additionally requires signatures from ${outstanding.join(", ")}. ` +
        "The backend only supports transactions authorized solely by their source account.",
    );
  }

  return {
    xdr: tx.toXdr(),
    authorizing_address: authorizingAddress,
    network_passphrase: NETWORK_PASSPHRASE,
    contract_id: PURPOSE_VAULT_CONTRACT_ID,
    // Simulation output. This is a PREDICTION, not a settled result — the
    // authoritative value only exists after the signed tx is submitted.
    simulated_result: simulated === undefined ? null : jsonSafe(simulated),
  };
}

async function buildCreateBridge({ sender, recipient, bucketInputs }) {
  const total = totalAllocation(bucketInputs);

  const built = await buildUnsigned(
    sender,
    (client) => client.create_bridge({ sender, recipient, buckets: bucketInputs }),
    { label: "create_bridge" },
  );

  return {
    ...built,
    // create_bridge escrows the full allocation from the sender in the same
    // transaction, so the sender needs this much real USDC and a trustline.
    total_allocation: baseUnitsToUsdc(total),
    total_allocation_base_units: total.toString(),
    bucket_count: bucketInputs.length,
    warnings: bucketWarnings(bucketInputs),
  };
}

async function buildSpend({ recipient, bridgeId, bucketId, destination, amountBase }) {
  return buildUnsigned(
    recipient,
    (client) =>
      client.spend({
        recipient,
        bridge_id: BigInt(bridgeId),
        bucket_id: Number(bucketId),
        destination,
        amount: amountBase,
      }),
    { label: "spend" },
  );
}

async function buildRequestSpend({ recipient, bridgeId, bucketId, destination, amountBase, memo }) {
  return buildUnsigned(
    recipient,
    (client) =>
      client.request_spend({
        recipient,
        bridge_id: BigInt(bridgeId),
        bucket_id: Number(bucketId),
        destination,
        amount: amountBase,
        memo,
      }),
    { label: "request_spend" },
  );
}

async function buildApproveSpend({ sender, bridgeId, requestId }) {
  return buildUnsigned(
    sender,
    (client) =>
      client.approve_spend({
        sender,
        bridge_id: BigInt(bridgeId),
        request_id: BigInt(requestId),
      }),
    { label: "approve_spend" },
  );
}

async function buildSetAllowlist({ recipient, bridgeId, bucketId, merchants: list }) {
  const built = await buildUnsigned(
    recipient,
    (client) =>
      client.set_allowlist({
        recipient,
        bridge_id: BigInt(bridgeId),
        bucket_id: Number(bucketId),
        merchants: list,
      }),
    { label: "set_allowlist" },
  );

  return {
    ...built,
    merchant_count: list.length,
    warnings:
      list.length === 0
        ? ["An empty allowlist blocks all spending from this bucket until it is set again."]
        : [],
  };
}

async function buildReclaim({ sender, bridgeId, bucketId }) {
  return buildUnsigned(
    sender,
    (client) =>
      client.reclaim({
        sender,
        bridge_id: BigInt(bridgeId),
        bucket_id: Number(bucketId),
      }),
    { label: "reclaim" },
  );
}

// ---- Submission --------------------------------------------------------

/**
 * Submit a wallet-signed transaction and poll to a definitive outcome.
 *
 * Reports exactly what the network reported. A transaction that is still
 * NOT_FOUND after polling is returned as `pending` with its hash — never as
 * a success.
 */
async function submitSignedXdr(signedXdr, { attempts = 20 } = {}) {
  if (typeof signedXdr !== "string" || signedXdr.trim() === "") {
    throw new ValidationError("signedXdr is required");
  }

  const sdk = await loadSdk();
  const { rpc, TransactionBuilder } = sdk;

  let tx;
  try {
    tx = TransactionBuilder.fromXDR(signedXdr.trim(), NETWORK_PASSPHRASE);
  } catch (err) {
    throw new ValidationError(`signedXdr is not a valid transaction envelope: ${err.message}`);
  }

  const server = new rpc.Server(SOROBAN_RPC_URL);
  const sent = await server.sendTransaction(tx);

  if (sent.status === "ERROR" || sent.status === "DUPLICATE") {
    return {
      submitted: false,
      status: sent.status,
      hash: sent.hash ?? null,
      error: sent.errorResult ? jsonSafe(sent.errorResult) : null,
    };
  }

  const final = await server.pollTransaction(sent.hash, { attempts });

  if (final.status === "SUCCESS") {
    let returnValue = null;
    if (final.returnValue) {
      try {
        const native = sdk.scValToNative(final.returnValue);
        returnValue = typeof native === "bigint" ? native.toString() : jsonSafe(native);
      } catch {
        returnValue = null;
      }
    }

    return {
      submitted: true,
      status: "SUCCESS",
      hash: sent.hash,
      ledger: final.ledger ?? null,
      // The contract's own return — for create_bridge, the real bridge id.
      return_value: returnValue,
    };
  }

  if (final.status === "NOT_FOUND") {
    return {
      submitted: true,
      status: "PENDING",
      hash: sent.hash,
      detail: `Transaction was accepted but had not reached a ledger after ${attempts} polling attempts. Poll /api/contract/transaction/${sent.hash} for the final outcome.`,
    };
  }

  return {
    submitted: true,
    status: final.status,
    hash: sent.hash,
    error: final.resultXdr ? final.resultXdr.toXDR("base64") : null,
  };
}

/**
 * Look up a previously submitted transaction without resubmitting it.
 *
 * `return_value` is the contract's own return — for a `create_bridge`
 * transaction that is the real on-chain bridge id. It is only populated for a
 * SUCCESS, so a caller can never read an id out of an unconfirmed transaction.
 *
 * Note: Soroban RPC retains only a limited window of recent ledgers, so an
 * older transaction legitimately reports NOT_FOUND. That is not success.
 */
async function getTransaction(hash) {
  if (typeof hash !== "string" || !/^[0-9a-f]{64}$/i.test(hash)) {
    throw new ValidationError("hash must be a 64-character hex transaction hash");
  }
  const sdk = await loadSdk();
  const server = new sdk.rpc.Server(SOROBAN_RPC_URL);
  const result = await server.getTransaction(hash);

  let returnValue = null;
  if (result.status === "SUCCESS" && result.returnValue) {
    try {
      const native = sdk.scValToNative(result.returnValue);
      returnValue = typeof native === "bigint" ? native.toString() : jsonSafe(native);
    } catch {
      returnValue = null;
    }
  }

  return {
    hash,
    status: result.status,
    ledger: result.ledger ?? null,
    return_value: returnValue,
  };
}

/**
 * Prove that `hash` is a confirmed `create_bridge` invocation of OUR deployed
 * contract, and return what that transaction actually did.
 *
 * Checking only "status === SUCCESS and a u64 came back" is NOT sufficient:
 * `request_spend` also returns a u64, so its hash would otherwise be accepted
 * and written as a bridge id. This decodes the transaction envelope and
 * verifies the invoked contract address and function name before trusting any
 * of it.
 *
 * Returns `{ ok: false, reason, status }` rather than throwing for the
 * expected rejection paths, so callers can map each to a precise HTTP status.
 *
 * LIMITATION: the network is whatever SOROBAN_RPC_URL points at (Testnet by
 * configuration). A transaction hash is not itself network-tagged, so "exists
 * on this network" is established by the RPC endpoint answering for it, not by
 * anything inside the hash.
 */
async function verifyCreateBridgeTransaction(hash) {
  if (typeof hash !== "string" || !/^[0-9a-f]{64}$/i.test(hash)) {
    throw new ValidationError("hash must be a 64-character hex transaction hash");
  }

  const sdk = await loadSdk();
  const server = new sdk.rpc.Server(SOROBAN_RPC_URL);

  let tx;
  try {
    tx = await server.getTransaction(hash);
  } catch (err) {
    return { ok: false, reason: `Soroban RPC could not be reached: ${err.message}`, rpc: true };
  }

  if (tx.status !== "SUCCESS") {
    return {
      ok: false,
      status: tx.status,
      reason:
        tx.status === "NOT_FOUND"
          ? `Transaction ${hash} was not found on this network. Note that Soroban RPC only retains a limited window of recent ledgers, so an older transaction can report NOT_FOUND even though it succeeded.`
          : `Transaction ${hash} is ${tx.status}, not SUCCESS.`,
    };
  }

  // Decode the envelope and confirm WHAT was actually invoked.
  let contractId;
  let functionName;
  let args;
  try {
    const envelope = tx.envelopeXdr;
    const inner = envelope.v1 ?? envelope.value;
    const operations = inner.tx.operations;

    if (!Array.isArray(operations) || operations.length !== 1) {
      return {
        ok: false,
        status: tx.status,
        reason: `Expected exactly one operation, found ${operations?.length ?? 0}.`,
      };
    }

    const hostOp = operations[0].body?.invokeHostFunctionOp;
    const invoke = hostOp?.hostFunction?.invokeContract;
    if (!invoke) {
      return {
        ok: false,
        status: tx.status,
        reason: "That transaction is not a Soroban contract invocation.",
      };
    }

    contractId = sdk.Address.fromScAddress(invoke.contractAddress).toString();
    functionName = invoke.functionName.toString();
    args = invoke.args;
  } catch (err) {
    return {
      ok: false,
      status: tx.status,
      reason: `Could not decode the transaction envelope: ${err.message}`,
    };
  }

  if (contractId !== PURPOSE_VAULT_CONTRACT_ID) {
    return {
      ok: false,
      status: tx.status,
      reason: `That transaction invoked contract ${contractId}, not the deployed PurposeVault ${PURPOSE_VAULT_CONTRACT_ID}.`,
    };
  }

  if (functionName !== "create_bridge") {
    return {
      ok: false,
      status: tx.status,
      reason: `That transaction invoked "${functionName}", not "create_bridge". Only a create_bridge transaction establishes a bridge id.`,
    };
  }

  if (!tx.returnValue) {
    return {
      ok: false,
      status: tx.status,
      reason: "That create_bridge transaction returned no value, so no bridge id can be read.",
    };
  }

  let bridgeId;
  try {
    const native = sdk.scValToNative(tx.returnValue);
    if (typeof native !== "bigint" && typeof native !== "number") {
      return {
        ok: false,
        status: tx.status,
        reason: `create_bridge returned ${typeof native}, not an integer bridge id.`,
      };
    }
    bridgeId = native.toString();
  } catch (err) {
    return {
      ok: false,
      status: tx.status,
      reason: `Could not decode the return value: ${err.message}`,
    };
  }

  // create_bridge(sender, recipient, buckets)
  let sender = null;
  let recipient = null;
  try {
    if (args.length >= 2) {
      sender = sdk.scValToNative(args[0]);
      recipient = sdk.scValToNative(args[1]);
    }
  } catch {
    // Leave null; the caller treats unknown as "cannot cross-check".
  }

  return {
    ok: true,
    status: tx.status,
    hash,
    ledger: tx.ledger ?? null,
    contract_id: contractId,
    function_name: functionName,
    bridge_id: bridgeId,
    sender: typeof sender === "string" ? sender : null,
    recipient: typeof recipient === "string" ? recipient : null,
  };
}

module.exports = {
  ContractCallError,
  CONTRACT_ID: PURPOSE_VAULT_CONTRACT_ID,
  verifyCreateBridgeTransaction,
  getUsdcToken,
  getBridge,
  quoteLocal,
  buildCreateBridge,
  buildSpend,
  buildRequestSpend,
  buildApproveSpend,
  buildSetAllowlist,
  buildReclaim,
  submitSignedXdr,
  getTransaction,
};
