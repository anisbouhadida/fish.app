import { destinationLabels, savingsSummary, SavingsEntry } from './savings';

const entry: SavingsEntry = {
  id: '1',
  month: '2026-01-01',
  holding_id: 'a',
  category: 'bank',
  name: 'Vault',
  currency: 'EUR',
  kind: 'contribution',
  amount: 20000,
  purpose: 'Emergency',
  saved_at: '2026-01-02T12:00:00Z',
};
const entries: SavingsEntry[] = [
  entry,
  { ...entry, id: '2', holding_id: 'b', category: 'cash', amount: 3000 },
  { ...entry, id: '3', purpose: 'Retirement', amount: 5000 },
  { ...entry, id: '4', purpose: null, amount: 1000, kind: 'withdrawal' },
  { ...entry, id: '5', amount: 500, kind: 'interest' },
  { ...entry, id: '6', month: '2026-02-01', amount: 400 },
  { ...entry, id: '7', month: '2025-12-01', amount: 100000 },
  { ...entry, id: '8', currency: 'DZD', holding_id: 'd', category: 'gold', amount: 200000 },
];

it('reconciles destination and purpose across months, currencies and years', () => {
  const summary = savingsSummary(entries, '2026-01', 'EUR');
  expect(summary.month.total).toEqual({
    contribution: 28000,
    withdrawal: 1000,
    interest: 500,
    net: 27000,
  });
  expect(summary.year.total.net).toBe(27400);
  expect(summary.month.destinations.map((group) => group.total.net)).toEqual([24000, 3000]);
  expect(summary.month.purposes.map((group) => group.total.net)).toEqual([23000, 5000, -1000]);
  for (const period of [summary.month, summary.year]) {
    for (const groups of [period.destinations, period.purposes]) {
      for (const key of ['net', 'contribution', 'withdrawal', 'interest'] as const) {
        expect(groups.reduce((sum, group) => sum + (group.total[key] ?? 0), 0)).toEqual(
          period.total[key],
        );
      }
    }
  }
  expect(savingsSummary(entries, '2026-01', 'DZD').month.total.net).toBe(200000);
});
it('distinguishes identical holding names throughout the year', () => {
  const other = { ...entry, holding_id: 'other', id: 'b', month: '2026-02-01' };
  const { month, year } = savingsSummary([entry, other], '2026-01', 'EUR');
  expect(year.destinations[0].label).not.toEqual(year.destinations[1].label);
  expect(month.destinations[0].label).toEqual(year.destinations[0].label);
  expect(savingsSummary([entry], '2026-01', 'EUR').month.destinations[0].label).toBe(
    entry.name + ' · Bank account',
  );
});
it('disambiguates equivalent rendered destination names without changing the data', () => {
  const labels = destinationLabels([
    { ...entry, name: 'Café Fund', holding_id: 'alpha' },
    { ...entry, name: 'Cafe\u0301  Fund', holding_id: 'beta' },
  ]);
  expect(labels.get('alpha')).toContain('alpha');
  expect(labels.get('beta')).toContain('beta');
});

it('keeps compact labels for distinct holdings and falls back to full references on a prefix collision', () => {
  const first = { ...entry, holding_id: '12345678-first' };
  const other = { ...entry, holding_id: '12345678-second' };
  const separateCurrency = { ...entry, holding_id: 'dinar', currency: 'DZD' as const };
  const labels = destinationLabels([first, first, other, separateCurrency]);
  expect(labels.get(first.holding_id)).toContain(first.holding_id);
  expect(labels.get(other.holding_id)).toContain(other.holding_id);
  expect(labels.get(separateCurrency.holding_id)).toBe('Vault · Bank account');
});
it('uses structured investment and bank labels without null or duplicate text in Savings', () => {
  const account = {
    ...entry,
    name: 'Investment account',
    category: 'investment' as const,
    investment_holding_type: 'account',
    institution: 'Broker',
    account_type: null,
  };
  const namesake = { ...account, holding_id: 'second', institution: 'Other broker' };
  const bank = {
    ...entry,
    holding_id: 'bank',
    name: 'Savings account',
    bank_account_type: 'savings',
    account_type: 'Savings account',
    institution: 'Bank',
  };
  const labels = destinationLabels([account, namesake, bank]);
  expect(labels.get(account.holding_id)).toBe('Investment account · a · Broker');
  expect(labels.get(namesake.holding_id)).toBe('Investment account · second · Other broker');
  expect(labels.get(bank.holding_id)).toBe('Savings account · Bank');
  const summary = savingsSummary([account, namesake], '2026-01', 'EUR');
  expect(summary.month.destinations[0].label).toBe(labels.get(account.holding_id));
  expect(summary.month.destinations[1].label).toBe(labels.get(namesake.holding_id));
});
it('separates missing, interest only, net zero and net withdrawals', () => {
  const net = (rows: SavingsEntry[]) => savingsSummary(rows, '2026-01', 'EUR').month.total.net;
  expect(net([])).toBeNull();
  expect(net([entries[4]])).toBeNull();
  expect(net([entry, { ...entry, id: '2', kind: 'withdrawal' }])).toBe(0);
  expect(net([entries[3]])).toBe(-1000);
  expect(() => net([entry, { ...entry, id: '2', amount: Number.MAX_SAFE_INTEGER }])).toThrow();
});
