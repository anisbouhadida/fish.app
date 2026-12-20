import { netWorth, type Valuation } from './net-worth';

function item(
  category: Valuation['category'],
  amount: number,
  due: number | null = null,
  currency: Valuation['currency'] = 'EUR',
): Valuation {
  return {
    holding_id: category,
    category,
    amount,
    due,
    currency,
    name: category,
    valuation_date: '2025-01-01',
  };
}

describe('net worth', () => {
  it('reconciles the worked example without counting the current portion twice', () => {
    const result = netWorth(
      [
        item('bank', 250000),
        item('cash', 50000),
        item('investment', 700000),
        item('long_term_debt', 400000, 150000),
        item('gold', 900, null, 'DZD'),
      ],
      'EUR',
    )!;
    expect(result).toMatchObject({
      assets: 1000000,
      liabilities: 400000,
      net: 600000,
      liquid: 300000,
      due: 150000,
      solvency: 0.6,
      liquidity: 2,
    });
    expect(result.groups.map((g) => g.amount)).toEqual([300000, 700000, 400000]);
  });

  it('distinguishes missing portions, explicit zeroes and current debt', () => {
    const rows = [item('cash', 100), item('current_debt', 200), item('credit', 100)];
    expect(netWorth(rows, 'EUR')).toMatchObject({
      net: -200,
      solvency: -2,
      due: null,
      liquidity: null,
    });
    rows[2] = item('credit', 100, 0);
    expect(netWorth(rows, 'EUR')).toMatchObject({ due: 200, liquidity: 0.5 });
    rows[1] = item('current_debt', 200, 50);
    expect(netWorth(rows, 'EUR')).toMatchObject({ due: 50, liquidity: 2 });
    expect(netWorth([item('long_term_debt', 0)], 'EUR')).toMatchObject({
      due: 0,
      solvency: null,
      liquidity: null,
    });
    expect(netWorth([item('cash', 0)], 'DZD')).toBeNull();
  });

  it('keeps the currency at zero when its last holding closes, without counting proceeds twice', () => {
    const closed = { ...item('bank', 500), is_closure: true };
    expect(netWorth([closed], 'EUR')).toMatchObject({ assets: 0, net: 0, groups: [] });
    expect(netWorth([closed, item('cash', 500)], 'EUR')?.assets).toBe(500);
  });

  it('groups gold, property and other assets separately from liquid money', () => {
    const rows = [
      item('gold', 400),
      item('property', 900),
      item('other', 20),
      item('current_debt', 10),
    ];
    expect(netWorth(rows, 'EUR')).toMatchObject({
      liquid: 0,
      assets: 1320,
      net: 1310,
      liquidity: 0,
    });
  });
});
