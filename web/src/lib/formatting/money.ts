// Exact USDC amount handling for the on-chain path.
//
// The contract stores i128 counts of base units at 7 decimals. A JavaScript
// `number` cannot represent either side faithfully: 0.1 + 0.2 !== 0.3, and
// base-unit counts exceed 2^53 well before they exceed i128. Everything here
// is strings and BigInt.
//
// `currency.ts` remains the display formatter for the existing Supabase-backed
// UI; this module is specifically for amounts that reach the contract.

export const USDC_DECIMALS = 7;

const SCALE = 10n ** BigInt(USDC_DECIMALS);

export class MoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MoneyError";
  }
}

/** True for a non-negative decimal with at most 7 fractional digits. */
export function isValidUsdcAmount(value: string): boolean {
  if (!/^\d+(\.\d+)?$/.test(value)) return false;
  const [, fraction = ""] = value.split(".");
  return fraction.length <= USDC_DECIMALS;
}

/**
 * Normalise a form value into a canonical decimal string.
 *
 * Accepts the `number` the existing form inputs produce, but converts via
 * `toString()` and then validates, so an unrepresentable amount is rejected
 * rather than silently rounded. Returns null for empty input.
 */
export function toUsdcDecimalString(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined || value === "") return null;

  const text = typeof value === "number" ? String(value) : value.trim();
  if (text === "") return null;

  if (/e/i.test(text)) {
    throw new MoneyError(
      `Amount "${text}" is in exponential notation and cannot be converted exactly.`,
    );
  }
  if (!isValidUsdcAmount(text)) {
    throw new MoneyError(
      `Amount "${text}" must be a non-negative number with at most ${USDC_DECIMALS} decimal places.`,
    );
  }

  return text;
}

/** Decimal string -> i128 base units. */
export function toBaseUnits(value: string): bigint {
  if (!isValidUsdcAmount(value)) {
    throw new MoneyError(`Amount "${value}" is not a valid USDC amount.`);
  }
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * SCALE + BigInt(fraction.padEnd(USDC_DECIMALS, "0") || "0");
}

/** Base units -> decimal string, trailing zeros trimmed, no rounding. */
export function fromBaseUnits(base: bigint | string): string {
  const value = typeof base === "string" ? BigInt(base) : base;
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const fraction = (abs % SCALE).toString().padStart(USDC_DECIMALS, "0").replace(/0+$/, "");
  return `${negative ? "-" : ""}${abs / SCALE}${fraction ? `.${fraction}` : ""}`;
}

/** Exact sum of decimal amounts. Used for bucket allocation totals. */
export function sumUsdc(values: Array<string | null>): string {
  let total = 0n;
  for (const v of values) {
    if (v === null || v === "") continue;
    total += toBaseUnits(v);
  }
  return fromBaseUnits(total);
}

/** Exact comparison. Returns -1, 0 or 1. */
export function compareUsdc(a: string, b: string): -1 | 0 | 1 {
  const left = toBaseUnits(a);
  const right = toBaseUnits(b);
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

/** Exact difference a - b, which may be negative. */
export function subtractUsdc(a: string, b: string): string {
  return fromBaseUnits(toBaseUnits(a) - toBaseUnits(b));
}

/** Display helper: "1234.5" -> "1,234.5 USDC". Never used for arithmetic. */
export function displayUsdc(value: string, withSymbol = true): string {
  const [whole, fraction] = value.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const text = fraction ? `${grouped}.${fraction}` : grouped;
  return withSymbol ? `${text} USDC` : text;
}
