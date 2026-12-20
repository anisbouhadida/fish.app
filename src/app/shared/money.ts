export type Currency = 'EUR' | 'DZD';

export function checkedAmount(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError('Enter an amount between 0 and 90071992547409.91.');
  }
  return value;
}

export function parseAmount(input: string): number | null {
  const value = input.trim();
  if (!value) return null;
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(value);
  if (!match) throw new Error('Use a positive amount or zero with up to two decimal places.');
  return checkedAmount(Number(match[1] + (match[2] ?? '').padEnd(2, '0')));
}

export function formatAmount(amount: number): string {
  const digits = checkedAmount(amount).toString().padStart(3, '0');
  return digits.slice(0, -2) + '.' + digits.slice(-2);
}

const wholeUnits = new Intl.NumberFormat('en-GB');

export function displayMoney(
  amount: number | bigint,
  currency: Currency | null,
  signed = false,
): string {
  const units = BigInt(amount);
  const magnitude = units < 0n ? -units : units;
  const sign = units < 0n ? '−' : signed && units > 0n ? '+' : '';
  const fraction = (magnitude % 100n).toString().padStart(2, '0');
  const unit = currency ? currency + ' ' : '';
  return `${sign}${unit}${wholeUnits.format(magnitude / 100n)}.${fraction}`;
}

export function sumAmounts(rows: readonly { currency: Currency; amount: number }[]): number {
  let total = 0;
  for (const row of rows) {
    if (row.currency !== rows[0].currency) throw new Error('Currencies must match.');
    total = checkedAmount(total + checkedAmount(row.amount));
  }
  return total;
}
