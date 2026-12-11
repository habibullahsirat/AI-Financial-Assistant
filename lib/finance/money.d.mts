export function parseMoneyInput(raw: string): string | null;
export function parseMoneyBound(raw: string): string | null;
export function decimalToMinorUnits(value: string): bigint;
export function minorUnitsToDecimal(value: bigint): string;
export function subtractMoney(income: string, expenses: string): string;
export function formatBdt(amount: string): string;
