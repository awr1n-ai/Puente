// Exact-money tests for the on-chain amount path.
// Run with Node's built-in runner; Node 24 strips the types natively.

import test from "node:test";
import assert from "node:assert/strict";

import {
  MoneyError,
  compareUsdc,
  displayUsdc,
  fromBaseUnits,
  isValidUsdcAmount,
  subtractUsdc,
  sumUsdc,
  toBaseUnits,
  toUsdcDecimalString,
} from "../src/lib/formatting/money.ts";

test("isValidUsdcAmount accepts up to 7 decimal places", () => {
  assert.equal(isValidUsdcAmount("1"), true);
  assert.equal(isValidUsdcAmount("0.0000001"), true);
  assert.equal(isValidUsdcAmount("1234567.8912345"), true);

  assert.equal(isValidUsdcAmount("0.00000001"), false, "8 dp is not representable");
  assert.equal(isValidUsdcAmount("-1"), false);
  assert.equal(isValidUsdcAmount("abc"), false);
  assert.equal(isValidUsdcAmount(""), false);
});

test("toBaseUnits scales exactly by 7 decimals", () => {
  assert.equal(toBaseUnits("1"), 10_000_000n);
  assert.equal(toBaseUnits("10"), 100_000_000n);
  assert.equal(toBaseUnits("0.0000001"), 1n);
});

test("amounts a float would corrupt stay exact", () => {
  // 0.1 + 0.2 !== 0.3 in binary floating point.
  assert.notEqual(0.1 + 0.2, 0.3);
  assert.equal(sumUsdc(["0.1", "0.2"]), "0.3");

  // And a total that a float sum would drift on.
  assert.equal(sumUsdc(["0.1", "0.2", "0.3", "0.4"]), "1");
});

test("sums exceeding Number.MAX_SAFE_INTEGER in base units remain exact", () => {
  // 1e12 USDC is 1e19 base units, far past 2^53.
  assert.equal(toBaseUnits("1000000000000"), 10_000_000_000_000_000_000n);
  assert.equal(sumUsdc(["1000000000000", "0.0000001"]), "1000000000000.0000001");
});

test("fromBaseUnits round-trips and trims trailing zeros", () => {
  assert.equal(fromBaseUnits(10_000_000n), "1");
  assert.equal(fromBaseUnits(0n), "0");
  assert.equal(fromBaseUnits(1n), "0.0000001");
  // Matches the figures recorded in DEPLOYMENT.md for bridge 1.
  assert.equal(fromBaseUnits(100_000_000n), "10");
  assert.equal(fromBaseUnits(40_000_000n), "4");
  assert.equal(fromBaseUnits(60_000_000n), "6");
});

test("toUsdcDecimalString normalises form values and rejects the unrepresentable", () => {
  assert.equal(toUsdcDecimalString(25), "25");
  assert.equal(toUsdcDecimalString("10.5"), "10.5");
  assert.equal(toUsdcDecimalString(""), null);
  assert.equal(toUsdcDecimalString(null), null);
  assert.equal(toUsdcDecimalString(undefined), null);

  // Rounding a user's amount silently would be worse than refusing it.
  assert.throws(() => toUsdcDecimalString("0.00000001"), MoneyError);
  assert.throws(() => toUsdcDecimalString(-5), MoneyError);
  assert.throws(() => toUsdcDecimalString("1e7"), MoneyError, "exponential is rejected");
});

test("sumUsdc ignores empty entries so partially filled forms still total", () => {
  assert.equal(sumUsdc(["10", null, "5", ""]), "15");
  assert.equal(sumUsdc([]), "0");
});

test("compareUsdc and subtractUsdc are exact", () => {
  assert.equal(compareUsdc("10", "10"), 0);
  assert.equal(compareUsdc("9.9999999", "10"), -1);
  assert.equal(compareUsdc("10.0000001", "10"), 1);

  assert.equal(subtractUsdc("10", "4"), "6");
  assert.equal(subtractUsdc("10", "10"), "0");
  assert.equal(subtractUsdc("4", "10"), "-6", "over-allocation shows as negative");
});

test("displayUsdc groups thousands without touching precision", () => {
  assert.equal(displayUsdc("1234567.8912345"), "1,234,567.8912345 USDC");
  assert.equal(displayUsdc("100", false), "100");
  assert.equal(displayUsdc("0.0000001"), "0.0000001 USDC");
});
