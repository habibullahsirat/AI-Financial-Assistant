const MONEY_INPUT = /^\d{1,10}(?:\.\d{1,2})?$/;
const MONEY_BOUND = /^\d{1,10}(?:\.\d{1,2})?$/;

/** @param {string} raw */
export function parseMoneyInput(raw) {
  const value = raw.trim();
  if (!MONEY_INPUT.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  const normalizedWhole = whole.replace(/^0+(?=\d)/, "");
  const normalized = `${normalizedWhole}.${fraction.padEnd(2, "0")}`;
  if (BigInt(normalizedWhole) === 0n && BigInt(fraction.padEnd(2, "0")) === 0n)
    return null;
  return normalized;
}

/** @param {string} raw */
export function parseMoneyBound(raw) {
  const value = raw.trim();
  if (!MONEY_BOUND.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  const normalizedWhole = whole.replace(/^0+(?=\d)/, "");
  return `${normalizedWhole}.${fraction.padEnd(2, "0")}`;
}

/** @param {string} value */
export function decimalToMinorUnits(value) {
  const match = /^(-?)(\d+)\.(\d{2})$/.exec(value);
  if (!match) throw new TypeError("Expected a fixed two-decimal amount.");
  const cents = BigInt(match[2]) * 100n + BigInt(match[3]);
  return match[1] === "-" ? -cents : cents;
}

/** @param {bigint} value */
export function minorUnitsToDecimal(value) {
  const sign = value < 0n ? "-" : "";
  const absolute = value < 0n ? -value : value;
  return `${sign}${absolute / 100n}.${String(absolute % 100n).padStart(2, "0")}`;
}

/** @param {string} income @param {string} expenses */
export function subtractMoney(income, expenses) {
  return minorUnitsToDecimal(
    decimalToMinorUnits(income) - decimalToMinorUnits(expenses),
  );
}

/** @param {string} amount */
export function formatBdt(amount) {
  const match = /^(-?)(\d+)\.(\d{2})$/.exec(amount);
  if (!match) return "৳0.00";
  const grouped = new Intl.NumberFormat("en-BD", {
    maximumFractionDigits: 0,
  }).format(BigInt(match[2]));
  return `${match[1] ? "−" : ""}৳${grouped}.${match[3]}`;
}
