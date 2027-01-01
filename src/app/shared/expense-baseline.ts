import { checkedAmount, type Currency } from './money';

export type BaselineMethod = 'plan' | 'median';

export interface ExpenseMonth {
  month: string;
  currency: Currency;
  lines: readonly {
    category_id: string | null;
    category: string;
    kind: string;
    planned: number;
    actual: number | null;
  }[];
}

function median(values: number[]) {
  if (!values.length) return null;
  values.sort((a, b) => a - b);
  const middle = Math.floor(values.length / 2);
  if (values.length % 2) return values[middle];
  return Number((BigInt(values[middle - 1]) + BigInt(values[middle]) + 1n) / 2n);
}

export function expenseBaseline(
  plan: ExpenseMonth,
  selected: readonly string[],
  method: BaselineMethod,
  history: readonly ExpenseMonth[],
) {
  const included: {
    month: string;
    amount: number;
    items: { category: string; amount: number }[];
  }[] = [];
  const excluded: { month: string; reason: string; missing: string[] }[] = [];
  const ids = new Set(selected);
  const expenses = (row: ExpenseMonth) =>
    row.lines.filter(
      (line) => line.kind !== 'savings' && line.category_id !== null && ids.has(line.category_id),
    );
  const current = expenses(plan);
  if (!ids.size || ids.size !== selected.length || current.length !== ids.size) {
    return {
      amount: null,
      included,
      excluded,
      reason: ids.size
        ? $localize`Check selected expenses in this plan.`
        : $localize`Select expenses to maintain.`,
    };
  }
  if (method === 'plan') {
    const amount = current.reduce(
      (total, line) => checkedAmount(total + checkedAmount(line.planned)),
      0,
    );
    included.push({
      month: plan.month,
      amount,
      items: current.map((line) => ({ category: line.category, amount: line.planned })),
    });
    return { amount, included, excluded, reason: null };
  }
  for (const row of history) {
    if (row.month >= plan.month) continue;
    const lines = expenses(row);
    const reason =
      row.currency !== plan.currency
        ? $localize`Different currency`
        : lines.length !== ids.size
          ? $localize`Missing expense`
          : lines.some((line) => line.actual === null)
            ? $localize`Missing actual`
            : null;
    if (reason) {
      const missing =
        row.currency !== plan.currency
          ? []
          : current.flatMap((line) => {
              const previous = lines.find((item) => item.category_id === line.category_id);
              return !previous || previous.actual === null
                ? [previous?.category ?? line.category]
                : [];
            });
      excluded.push({ month: row.month, reason, missing });
    } else {
      const amount = lines.reduce(
        (total, line) => checkedAmount(total + checkedAmount(line.actual!)),
        0,
      );
      included.push({
        month: row.month,
        amount,
        items: lines.map((line) => ({ category: line.category, amount: line.actual! })),
      });
    }
  }
  const amount = median(included.map((row) => row.amount));
  return {
    amount,
    included,
    excluded,
    reason:
      amount === null
        ? $localize`No earlier month has all selected expenses reported in this currency.`
        : null,
  };
}
