// Pure helpers for translating between Puente's API shapes and the
// PurposeVault contract's ABI. Deliberately free of network and SDK imports
// so they can be unit-tested without an RPC endpoint.
//
// Every limit below is taken from the deployed contract source
// (contracts/purpose-vault/src/lib.rs). Soroban `String::len()` counts BYTES,
// so these are validated as byte lengths, not UTF-16 code units.

const { USDC_DECIMALS } = require("../config/contract");

const LIMITS = {
  MAX_BUCKET_NAME_LEN: 64,
  MAX_BUCKET_CATEGORY_LEN: 32,
  MAX_CURRENCY_CODE_LEN: 8,
  MAX_BUCKETS_PER_BRIDGE: 20,
  MAX_ALLOWLIST_SIZE: 20,
  MAX_MEMO_LEN: 140,
};

const RULES = ["Free", "MerchantLocked", "ApprovalRequired"];

const SCALE = 10n ** BigInt(USDC_DECIMALS);

class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "ValidationError";
  }
}

function byteLen(value) {
  return Buffer.byteLength(String(value), "utf8");
}

// ---- Amounts -----------------------------------------------------------
// The contract stores i128 base units. Going through `number` would lose
// precision above 2^53 and introduce binary-fraction error on ordinary
// decimals, so this path is strings and BigInt only.

function usdcToBaseUnits(amount) {
  const text = typeof amount === "number" ? amount.toString() : String(amount ?? "").trim();

  if (!/^\d+(\.\d+)?$/.test(text)) {
    throw new ValidationError(
      `Invalid USDC amount "${text}": expected a non-negative decimal number`,
    );
  }

  const [whole, fraction = ""] = text.split(".");
  if (fraction.length > USDC_DECIMALS) {
    throw new ValidationError(
      `Invalid USDC amount "${text}": at most ${USDC_DECIMALS} decimal places are representable`,
    );
  }

  return BigInt(whole) * SCALE + BigInt(fraction.padEnd(USDC_DECIMALS, "0") || "0");
}

function baseUnitsToUsdc(base) {
  const value = typeof base === "bigint" ? base : BigInt(base);
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const fraction = (abs % SCALE).toString().padStart(USDC_DECIMALS, "0").replace(/0+$/, "");
  return `${negative ? "-" : ""}${abs / SCALE}${fraction ? `.${fraction}` : ""}`;
}

// ---- Addresses ---------------------------------------------------------
// Shape check only. The Stellar SDK performs real strkey/checksum validation
// when the argument is encoded, so this exists to return a clean 400 instead
// of a 500 from deep inside the SDK.

function assertAccountAddress(value, field) {
  if (typeof value !== "string" || !/^G[A-Z2-7]{55}$/.test(value)) {
    throw new ValidationError(`${field} must be a Stellar account address (G...), got "${value}"`);
  }
  return value;
}

function assertAnyAddress(value, field) {
  if (typeof value !== "string" || !/^[GC][A-Z2-7]{55}$/.test(value)) {
    throw new ValidationError(
      `${field} must be a Stellar account (G...) or contract (C...) address, got "${value}"`,
    );
  }
  return value;
}

// ---- Rule enum ---------------------------------------------------------

function toContractRule(rule) {
  if (!RULES.includes(rule)) {
    throw new ValidationError(`rule must be one of ${RULES.join(", ")}, got "${rule}"`);
  }
  return { tag: rule, values: undefined };
}

function fromContractRule(rule) {
  return rule && typeof rule === "object" ? rule.tag : rule;
}

// ---- Timestamps --------------------------------------------------------

function toUnixSeconds(value, field) {
  if (value === null || value === undefined || value === "") return undefined;

  if (typeof value === "number" || /^\d+$/.test(String(value))) {
    return BigInt(Math.trunc(Number(value)));
  }

  const ms = Date.parse(String(value));
  if (Number.isNaN(ms)) {
    throw new ValidationError(`${field} must be an ISO date or unix seconds, got "${value}"`);
  }
  return BigInt(Math.floor(ms / 1000));
}

// ---- BucketInput -------------------------------------------------------

/**
 * Translate one API bucket into the contract's BucketInput.
 *
 * Accepts either the web layer's field names (allocated_amount, expiry_date,
 * daily_limit as a decimal) or the contract's own (cap in base units).
 */
function toBucketInput(raw, index) {
  const at = `buckets[${index}]`;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new ValidationError(`${at} must be an object`);
  }

  const name = String(raw.name ?? "").trim();
  if (!name) throw new ValidationError(`${at}.name is required`);
  if (byteLen(name) > LIMITS.MAX_BUCKET_NAME_LEN) {
    throw new ValidationError(
      `${at}.name exceeds ${LIMITS.MAX_BUCKET_NAME_LEN} bytes (contract rejects with InputTooLong)`,
    );
  }

  const category = String(raw.category ?? "").trim();
  if (byteLen(category) > LIMITS.MAX_BUCKET_CATEGORY_LEN) {
    throw new ValidationError(
      `${at}.category exceeds ${LIMITS.MAX_BUCKET_CATEGORY_LEN} bytes (contract rejects with InputTooLong)`,
    );
  }

  const localCurrency = String(raw.local_currency ?? "").trim();
  if (byteLen(localCurrency) > LIMITS.MAX_CURRENCY_CODE_LEN) {
    throw new ValidationError(
      `${at}.local_currency exceeds ${LIMITS.MAX_CURRENCY_CODE_LEN} bytes (contract rejects with InputTooLong)`,
    );
  }

  const rawCap = raw.cap ?? raw.allocated_amount ?? raw.amount;
  if (rawCap === undefined || rawCap === null) {
    throw new ValidationError(`${at}.allocated_amount is required`);
  }
  const cap = raw.cap !== undefined ? BigInt(raw.cap) : usdcToBaseUnits(rawCap);
  if (cap <= 0n) {
    throw new ValidationError(
      `${at}.allocated_amount must be greater than zero (contract rejects with InvalidBucketConfig)`,
    );
  }

  let dailyLimit;
  const rawDaily = raw.daily_limit;
  if (rawDaily !== undefined && rawDaily !== null && rawDaily !== "") {
    dailyLimit = typeof rawDaily === "bigint" ? rawDaily : usdcToBaseUnits(rawDaily);
  }

  return {
    cap,
    category,
    daily_limit: dailyLimit,
    expiry: toUnixSeconds(raw.expiry ?? raw.expiry_date, `${at}.expiry_date`),
    local_currency: localCurrency,
    name,
    rule: toContractRule(raw.rule ?? "Free"),
  };
}

/**
 * Surface the two documented footguns in the deployed contract without
 * blocking them — both are specified behaviour, but silently accepting them
 * would let a caller permanently lock funds.
 */
function bucketWarnings(buckets) {
  const warnings = [];

  buckets.forEach((b, i) => {
    // Option::None reaches us as undefined when we build it, but as null when
    // it comes back decoded from the chain. Treat both as unset.
    if (b.expiry == null) {
      warnings.push(
        `buckets[${i}] ("${b.name}") has no expiry: the contract can never reclaim it, so any unspent balance is permanently unrecoverable if the recipient never spends.`,
      );
    }
    if (b.daily_limit === 0n) {
      warnings.push(`buckets[${i}] ("${b.name}") has daily_limit 0, which makes it unspendable.`);
    }
  });

  return warnings;
}

function toBucketInputs(rawBuckets) {
  if (!Array.isArray(rawBuckets) || rawBuckets.length === 0) {
    throw new ValidationError("buckets must be a non-empty array");
  }
  if (rawBuckets.length > LIMITS.MAX_BUCKETS_PER_BRIDGE) {
    throw new ValidationError(
      `buckets may contain at most ${LIMITS.MAX_BUCKETS_PER_BRIDGE} entries (contract rejects with InvalidBucketConfig)`,
    );
  }

  const buckets = rawBuckets.map(toBucketInput);

  const names = new Set();
  for (const b of buckets) {
    if (names.has(b.name)) {
      throw new ValidationError(
        `duplicate bucket name "${b.name}" (contract rejects with InvalidBucketConfig)`,
      );
    }
    names.add(b.name);
  }

  return buckets;
}

function totalAllocation(buckets) {
  return buckets.reduce((sum, b) => sum + b.cap, 0n);
}

// ---- Merchant allowlist ------------------------------------------------

function toMerchantList(raw) {
  if (!Array.isArray(raw)) {
    throw new ValidationError("merchants must be an array (an empty array blocks all spending)");
  }
  if (raw.length > LIMITS.MAX_ALLOWLIST_SIZE) {
    throw new ValidationError(`merchants may contain at most ${LIMITS.MAX_ALLOWLIST_SIZE} entries`);
  }

  const seen = new Set();
  return raw.map((m, i) => {
    const addr = assertAnyAddress(m, `merchants[${i}]`);
    if (seen.has(addr)) {
      throw new ValidationError(
        `duplicate merchant "${addr}" (contract rejects with InvalidMerchant)`,
      );
    }
    seen.add(addr);
    return addr;
  });
}

function assertMemo(memo) {
  const text = String(memo ?? "");
  if (byteLen(text) > LIMITS.MAX_MEMO_LEN) {
    throw new ValidationError(
      `memo exceeds ${LIMITS.MAX_MEMO_LEN} bytes (contract rejects with InputTooLong)`,
    );
  }
  return text;
}

// ---- Contract errors ---------------------------------------------------

/**
 * Pull the numeric contract error code out of whatever the SDK threw.
 * Soroban surfaces these as `Error(Contract, #15)`. Returns null when the
 * failure was not a contract error (RPC failure, network error, ...), so
 * callers never mislabel an infrastructure problem as a contract rejection.
 */
function extractContractErrorCode(err) {
  if (err === null || err === undefined) return null;

  if (typeof err === "object") {
    if (Number.isInteger(err.code)) return err.code;
    if (Number.isInteger(err?.error?.code)) return err.error.code;
  }

  const text = typeof err === "string" ? err : (err.message ?? String(err));
  const match = /#(\d+)/.exec(text);
  return match ? Number(match[1]) : null;
}

// ---- JSON safety -------------------------------------------------------

/**
 * JSON.stringify throws on BigInt, and the contract returns i128/u64 as
 * BigInt everywhere. Amounts are emitted as strings so no precision is lost
 * in transit.
 */
function jsonSafe(value) {
  if (typeof value === "bigint") return value.toString();
  if (Array.isArray(value)) return value.map(jsonSafe);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, jsonSafe(v)]));
  }
  return value;
}

module.exports = {
  LIMITS,
  RULES,
  ValidationError,
  usdcToBaseUnits,
  baseUnitsToUsdc,
  assertAccountAddress,
  assertAnyAddress,
  toContractRule,
  fromContractRule,
  toUnixSeconds,
  toBucketInput,
  toBucketInputs,
  bucketWarnings,
  totalAllocation,
  toMerchantList,
  assertMemo,
  extractContractErrorCode,
  jsonSafe,
};
