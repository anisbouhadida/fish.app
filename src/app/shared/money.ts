export type Currency = 'EUR' | 'DZD';

// A link to an existing holding remains usable after hiding its currency.
export function currencyChoices(visible: readonly Currency[], requested: Currency | null) {
  return requested && !visible.includes(requested) ? [...visible, requested] : visible;
}

export function checkedAmount(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError($localize`Enter an amount between 0 and 90071992547409.91.`);
  }
  return value;
}

export function parseAmount(input: string): number | null {
  const value = input.trim();
  if (!value) return null;
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(value);
  if (!match)
    throw new Error($localize`Use a positive amount or zero with up to two decimal places.`);
  return checkedAmount(Number(match[1] + (match[2] ?? '').padEnd(2, '0')));
}

export function formatAmount(amount: number): string {
  const digits = checkedAmount(amount).toString().padStart(3, '0');
  return digits.slice(0, -2) + '.' + digits.slice(-2);
}

const wholeUnits = {
  'en-GB': new Intl.NumberFormat('en-GB'),
  'fr-FR': new Intl.NumberFormat('fr-FR'),
};

export function displayMoney(
  amount: number | bigint,
  currency: Currency | null,
  signed = false,
  format: keyof typeof wholeUnits = 'en-GB',
): string {
  const units = BigInt(amount);
  const magnitude = units < 0n ? -units : units;
  const sign = units < 0n ? '−' : signed && units > 0n ? '+' : '';
  const fraction = (magnitude % 100n).toString().padStart(2, '0');
  const unit = currency ? currency + ' ' : '';
  return `${sign}${unit}${wholeUnits[format].format(magnitude / 100n)}${format === 'fr-FR' ? ',' : '.'}${fraction}`;
}

export function sumAmounts(rows: readonly { currency: Currency; amount: number }[]): number {
  let total = 0;
  for (const row of rows) {
    if (row.currency !== rows[0].currency) throw new Error($localize`Currencies must match.`);
    total = checkedAmount(total + checkedAmount(row.amount));
  }
  return total;
}

export function planProgress(
  actual: number | null,
  planned: number | null,
  format: keyof typeof wholeUnits = 'en-GB',
) {
  if (actual === null || actual < 0 || planned === null || planned <= 0) return null;
  const target = BigInt(planned);
  const percent = (BigInt(actual) * 100n + target / 2n) / target;
  let label = wholeUnits[format].format(percent) + '%';
  // Never round a partial result to an exact milestone.
  if (percent === 0n && actual > 0) label = '<1%';
  if (percent === 100n && actual !== planned) label = actual < planned ? '<100%' : '>100%';
  return { label, value: Math.min(actual, planned), max: planned };
}
