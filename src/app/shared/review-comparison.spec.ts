import { timeline, type Snapshot } from './review-comparison';
import type { Currency } from './money';

function snapshot(
  date: string,
  order: number,
  amount: number,
  currency: Currency = 'EUR',
): Snapshot {
  return {
    date,
    order,
    id: String(order),
    savedAt: date + 'T12:00:00Z',
    items: [
      {
        name: 'Wallet',
        category: 'cash',
        currency,
        amount,
        holding_id: 'wallet',
        valuation_date: date,
        due: null,
      },
    ],
  };
}

describe('review timeline', () => {
  it('orders backdated and same-day reviews, preserves gaps and compares like currencies', () => {
    const history = [
      snapshot('2026-03-01', 2, 200),
      snapshot('2026-03-01', 3, 250),
      snapshot('2026-01-01', 4, 100),
      snapshot('2026-02-01', 1, 700, 'DZD'),
    ];
    const euro = timeline(history, 'EUR');
    expect(euro.map((point) => point.totals?.net)).toEqual([100, undefined, 200, 250]);
    expect(euro.map((point) => point.change?.net)).toEqual([undefined, undefined, 100n, 50n]);
    const dinar = timeline(history, 'DZD');
    expect(dinar[1].totals?.net).toBe(700);
    expect(dinar[1].change).toBeNull();
    expect(dinar[1].added).toEqual([]);
  });
  it('compares by identity even when names match and preserves negative changes', () => {
    const first = snapshot('2026-01-01', 1, 100);
    const later = snapshot('2026-06-01', 2, 50);
    later.items.push({
      ...later.items[0],
      holding_id: 'loan',
      category: 'current_debt',
      amount: 20,
    });
    const point = timeline([first, later], 'EUR')[1];
    expect(point.added.map((row) => row.holding_id)).toEqual(['loan']);
    expect(point.change).toMatchObject({ net: -70n, assets: -50n, liabilities: 20n });
  });
  it('keeps the last minor unit even across opposite safe-integer extremes', () => {
    const debt = snapshot('2025-01-01', 1, Number.MAX_SAFE_INTEGER);
    debt.items[0].category = 'current_debt';
    const gain = snapshot('2026-01-01', 2, Number.MAX_SAFE_INTEGER - 1);
    expect(timeline([debt, gain], 'EUR')[1].change?.net).toBe(18014398509481981n);
  });
});
