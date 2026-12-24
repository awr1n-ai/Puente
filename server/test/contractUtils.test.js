// Unit tests for the PurposeVault ABI translation helpers.
// No network, no RPC, no SDK — these are pure functions by design.

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  LIMITS,
  ValidationError,
  usdcToBaseUnits,
  baseUnitsToUsdc,
  assertAccountAddress,
  assertAnyAddress,
  toContractRule,
  fromContractRule,
  toUnixSeconds,
  toBucketInputs,
  bucketWarnings,
  totalAllocation,
  toMerchantList,
  assertMemo,
  extractContractErrorCode,
  jsonSafe,
} = require("../src/services/contractUtils");

const SENDER = "GAM2NCUTORBSS5IBZUEDXSUV3A6OPHCWRUGCPJJVPUDG34QQRK5ZA5OK";
const RECIPIENT = "GBM7FMMKPIL62E6H6SQFC2DA3AJOUSHIHBSRAPFGF67EXTCPBSQLGTQM";
const USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";

test("usdcToBaseUnits scales by exactly 7 decimals", () => {
  assert.equal(usdcToBaseUnits("1"), 10_000_000n);
  assert.equal(usdcToBaseUnits("10"), 100_000_000n);
  assert.equal(usdcToBaseUnits(25), 250_000_000n);
  assert.equal(usdcToBaseUnits("0.0000001"), 1n);
  assert.equal(usdcToBaseUnits("4"), 40_000_000n);
});

test("usdcToBaseUnits is exact for decimals a float would corrupt", () => {
  // 0.1 + 0.2 !== 0.3 in binary floating point; the string path must not care.
  assert.equal(usdcToBaseUnits("0.3"), 3_000_000n);
  assert.equal(usdcToBaseUnits("1234567.8912345"), 12_345_678_912_345n);
});

test("usdcToBaseUnits survives amounts beyond Number.MAX_SAFE_INTEGER", () => {
  // 1e12 USDC is 1e19 base units, well past 2^53.
  assert.equal(usdcToBaseUnits("1000000000000"), 10_000_000_000_000_000_000n);
});

test("usdcToBaseUnits rejects over-precise amounts rather than truncating", () => {
  assert.throws(() => usdcToBaseUnits("0.00000001"), ValidationError);
});

test("usdcToBaseUnits rejects malformed amounts", () => {
  for (const bad of ["-1", "abc", "", "1.2.3", "1e5", null, undefined, "  "]) {
    assert.throws(() => usdcToBaseUnits(bad), ValidationError, `expected rejection of ${bad}`);
  }
});

test("baseUnitsToUsdc round-trips and trims trailing zeros", () => {
  assert.equal(baseUnitsToUsdc(10_000_000n), "1");
  assert.equal(baseUnitsToUsdc(40_000_000n), "4");
  assert.equal(baseUnitsToUsdc(60_000_000n), "6");
  assert.equal(baseUnitsToUsdc(1n), "0.0000001");
  assert.equal(baseUnitsToUsdc(0n), "0");
  assert.equal(baseUnitsToUsdc("12345678912345"), "1234567.8912345");
});

test("baseUnitsToUsdc matches the recorded on-chain e2e figures", () => {
  // From contracts/purpose-vault/DEPLOYMENT.md.
  assert.equal(baseUnitsToUsdc(100_000_000n), "10");
  assert.equal(baseUnitsToUsdc(40_000_000n), "4");
  assert.equal(baseUnitsToUsdc(60_000_000n), "6");
});

test("address validation distinguishes accounts from contracts", () => {
  assert.equal(assertAccountAddress(SENDER, "sender"), SENDER);
  assert.throws(() => assertAccountAddress(USDC_SAC, "sender"), ValidationError);
  assert.throws(() => assertAccountAddress("GABC", "sender"), ValidationError);
  assert.throws(() => assertAccountAddress(undefined, "sender"), ValidationError);

  // Merchants may be either a wallet or a contract.
  assert.equal(assertAnyAddress(USDC_SAC, "merchant"), USDC_SAC);
  assert.equal(assertAnyAddress(SENDER, "merchant"), SENDER);
  assert.throws(() => assertAnyAddress("nonsense", "merchant"), ValidationError);
});

test("rule enum maps to and from the contract tag representation", () => {
  assert.deepEqual(toContractRule("Free"), { tag: "Free", values: undefined });
  assert.deepEqual(toContractRule("MerchantLocked"), { tag: "MerchantLocked", values: undefined });
  assert.equal(
    fromContractRule({ tag: "ApprovalRequired", values: undefined }),
    "ApprovalRequired",
  );
  assert.throws(() => toContractRule("Whatever"), ValidationError);
});

test("toUnixSeconds accepts ISO dates and passthrough integers", () => {
  assert.equal(toUnixSeconds("1970-01-01T00:00:10Z", "expiry"), 10n);
  assert.equal(toUnixSeconds(1766000000, "expiry"), 1766000000n);
  assert.equal(toUnixSeconds(null, "expiry"), undefined);
  assert.equal(toUnixSeconds("", "expiry"), undefined);
  assert.throws(() => toUnixSeconds("not-a-date", "expiry"), ValidationError);
});

test("toBucketInputs converts the web layer bucket shape", () => {
  const buckets = toBucketInputs([
    {
      name: "Groceries",
      category: "food",
      allocated_amount: "10",
      rule: "Free",
      daily_limit: "2",
      expiry_date: "2026-12-31T00:00:00Z",
      local_currency: "VND",
    },
  ]);

  assert.equal(buckets.length, 1);
  assert.equal(buckets[0].cap, 100_000_000n);
  assert.equal(buckets[0].daily_limit, 20_000_000n);
  assert.deepEqual(buckets[0].rule, { tag: "Free", values: undefined });
  assert.equal(typeof buckets[0].expiry, "bigint");
  assert.equal(totalAllocation(buckets), 100_000_000n);
});

test("toBucketInputs enforces the contract input limits", () => {
  const base = { name: "A", category: "food", allocated_amount: "1", rule: "Free" };

  assert.throws(() => toBucketInputs([]), ValidationError, "empty array rejected");
  assert.throws(() => toBucketInputs("nope"), ValidationError);

  assert.throws(
    () =>
      toBucketInputs(
        Array.from({ length: LIMITS.MAX_BUCKETS_PER_BRIDGE + 1 }, (_, i) => ({
          ...base,
          name: `b${i}`,
        })),
      ),
    ValidationError,
    "more than 20 buckets rejected",
  );

  // Exactly the maximum is allowed.
  assert.equal(
    toBucketInputs(
      Array.from({ length: LIMITS.MAX_BUCKETS_PER_BRIDGE }, (_, i) => ({ ...base, name: `b${i}` })),
    ).length,
    LIMITS.MAX_BUCKETS_PER_BRIDGE,
  );

  assert.throws(
    () => toBucketInputs([{ ...base, name: "x".repeat(LIMITS.MAX_BUCKET_NAME_LEN + 1) }]),
    ValidationError,
    "over-long name rejected",
  );
  assert.throws(
    () => toBucketInputs([{ ...base, category: "x".repeat(LIMITS.MAX_BUCKET_CATEGORY_LEN + 1) }]),
    ValidationError,
  );
  assert.throws(
    () =>
      toBucketInputs([{ ...base, local_currency: "x".repeat(LIMITS.MAX_CURRENCY_CODE_LEN + 1) }]),
    ValidationError,
  );
  assert.throws(
    () =>
      toBucketInputs([
        { ...base, name: "dup" },
        { ...base, name: "dup" },
      ]),
    ValidationError,
    "duplicate names rejected",
  );
  assert.throws(() => toBucketInputs([{ ...base, allocated_amount: "0" }]), ValidationError);
  assert.throws(() => toBucketInputs([{ name: "no amount", rule: "Free" }]), ValidationError);
});

test("name length is measured in bytes, matching Soroban String::len", () => {
  // 'é' is 2 bytes in UTF-8, so 33 of them exceed the 64-byte category cap
  // even though it is only 33 UTF-16 units.
  const multibyte = "é".repeat(33);
  assert.equal(multibyte.length, 33);
  assert.throws(
    () =>
      toBucketInputs([{ name: "ok", category: multibyte, allocated_amount: "1", rule: "Free" }]),
    ValidationError,
  );
});

test("bucketWarnings flags the two documented fund-locking footguns", () => {
  const buckets = toBucketInputs([
    { name: "no-expiry", category: "food", allocated_amount: "1", rule: "Free" },
    {
      name: "zero-daily",
      category: "food",
      allocated_amount: "1",
      rule: "Free",
      daily_limit: "0",
      expiry_date: "2026-12-31T00:00:00Z",
    },
  ]);

  const warnings = bucketWarnings(buckets);
  assert.equal(warnings.length, 2);
  assert.match(warnings[0], /never reclaim/);
  assert.match(warnings[1], /unspendable/);
});

test("merchant allowlist enforces size, uniqueness and address shape", () => {
  assert.deepEqual(toMerchantList([]), []);
  assert.deepEqual(toMerchantList([SENDER, USDC_SAC]), [SENDER, USDC_SAC]);

  assert.throws(() => toMerchantList("nope"), ValidationError);
  assert.throws(() => toMerchantList([SENDER, SENDER]), ValidationError, "duplicates rejected");
  assert.throws(() => toMerchantList(["bad"]), ValidationError);
  assert.throws(
    () => toMerchantList(Array.from({ length: LIMITS.MAX_ALLOWLIST_SIZE + 1 }, () => SENDER)),
    ValidationError,
  );
});

test("memo is capped at the contract limit, in bytes", () => {
  assert.equal(assertMemo("hello"), "hello");
  assert.equal(assertMemo(undefined), "");
  assert.equal(assertMemo("x".repeat(LIMITS.MAX_MEMO_LEN)).length, LIMITS.MAX_MEMO_LEN);
  assert.throws(() => assertMemo("x".repeat(LIMITS.MAX_MEMO_LEN + 1)), ValidationError);
  assert.throws(() => assertMemo("é".repeat(LIMITS.MAX_MEMO_LEN / 2 + 1)), ValidationError);
});

test("extractContractErrorCode reads Soroban contract error codes", () => {
  assert.equal(extractContractErrorCode(new Error("Error(Contract, #15)")), 15);
  assert.equal(extractContractErrorCode("HostError: Error(Contract, #1)"), 1);
  assert.equal(extractContractErrorCode({ code: 12 }), 12);
  assert.equal(extractContractErrorCode({ error: { code: 21 } }), 21);
});

test("extractContractErrorCode returns null for non-contract failures", () => {
  // An RPC outage must never be mislabelled as a contract rejection.
  assert.equal(extractContractErrorCode(new Error("fetch failed")), null);
  assert.equal(extractContractErrorCode(new Error("ECONNREFUSED")), null);
  assert.equal(extractContractErrorCode(null), null);
  assert.equal(extractContractErrorCode(undefined), null);
});

test("jsonSafe stringifies BigInt so responses can serialize", () => {
  assert.throws(() => JSON.stringify({ a: 1n }), TypeError);

  const safe = jsonSafe({
    bridge_id: 1n,
    buckets: [{ allocated: 100_000_000n, rule: { tag: "Free" } }],
    flag: true,
    nothing: null,
  });

  assert.deepEqual(safe, {
    bridge_id: "1",
    buckets: [{ allocated: "100000000", rule: { tag: "Free" } }],
    flag: true,
    nothing: null,
  });
  assert.doesNotThrow(() => JSON.stringify(safe));
});
