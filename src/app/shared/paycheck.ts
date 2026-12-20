import { checkedAmount } from './money';

export function paycheck(
  expected: number | null,
  received: number | null,
  annualTax: number | null,
  amounts: readonly number[],
) {
  if (expected !== null) checkedAmount(expected);
  if (received !== null) checkedAmount(received);
  const reserve = Number((BigInt(checkedAmount(annualTax ?? 0)) + 6n) / 12n);
  const pay = received ?? expected;
  const available = pay === null ? null : pay - reserve;
  const planned = amounts.reduce((sum, amount) => checkedAmount(sum + checkedAmount(amount)), 0);
  return {
    pay,
    reserve,
    available,
    planned,
    remaining: available === null ? null : BigInt(available) - BigInt(planned),
  };
}
