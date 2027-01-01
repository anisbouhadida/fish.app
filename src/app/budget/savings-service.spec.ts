import { TestBed } from '@angular/core/testing';
import { SupabaseClient } from '../shared/supabase-client';
import type { SavingsEntry } from '../shared/savings';
import { SavingsError, SavingsService } from './savings-service';

const entry: SavingsEntry = {
  id: 'entry',
  version: 1,
  affects_balance: true,
  month: '2026-01-01',
  kind: 'transfer',
  amount: 1040,
  holding_id: 'to',
  source_id: 'from',
  source_name: 'Vault',
  name: 'Reserve',
  category: 'bank',
  currency: 'EUR',
  purpose: null,
  saved_at: '2026-01-05T10:00:00Z',
};

describe('SavingsService', () => {
  const rpc = vi.fn();
  beforeEach(() => {
    rpc.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: SupabaseClient, useValue: { client: { rpc } } }],
    });
  });

  it('reads all activity in complete pages and scopes budget lookups to the selected year', async () => {
    const service = TestBed.inject(SavingsService);
    const second = { ...entry, id: 'second' };
    const range = vi
      .fn()
      .mockResolvedValueOnce({ data: [entry], count: 2 })
      .mockResolvedValueOnce({ data: [second], count: 2 })
      .mockResolvedValueOnce({ data: [entry], count: 1 });
    rpc.mockReturnValue({ range });
    expect(await service.allActivity()).toEqual([entry, second]);
    expect(range.mock.calls).toEqual([
      [0, 999],
      [1, 1000],
    ]);
    expect(rpc.mock.calls[0]).toEqual([
      'savings_ledger',
      { p_month: undefined },
      { count: 'exact' },
    ]);
    expect(await service.activity(entry.month)).toEqual([entry]);
    expect(rpc).toHaveBeenLastCalledWith(
      'savings_ledger',
      { p_month: entry.month },
      { count: 'exact' },
    );
  });

  it('sends a versioned mutation with independent preview and commit flags', async () => {
    const service = TestBed.inject(SavingsService);
    const changes = { id: entry.id, version: 2, balances: [], budgets: [] };
    rpc.mockResolvedValue({ data: changes });
    await service.save(entry);
    expect(rpc).toHaveBeenCalledWith('change_savings_entry', {
      p_request_id: entry.id,
      p_id: entry.id,
      p_version: 0,
      p_preview: false,
      p_today: expect.stringMatching(/^\d{4}-\d\d-\d\d$/),
      p_entry: {
        month: entry.month,
        kind: 'transfer',
        currency: 'EUR',
        amount: 1040,
        holding_id: 'to',
        source_id: 'from',
        purpose: null,
      },
    });
    for (const preview of [true, false]) {
      expect(await service.correct('action', entry, null, preview)).toEqual(changes);
      expect(rpc).toHaveBeenLastCalledWith(
        'change_savings_entry',
        expect.objectContaining({
          p_request_id: 'action',
          p_id: entry.id,
          p_version: 1,
          p_preview: preview,
          p_entry: {},
        }),
      );
    }
  });

  it('does not silently accept a conflicting or unconfirmed save', async () => {
    const service = TestBed.inject(SavingsService);
    rpc
      .mockResolvedValueOnce({ error: { message: 'Savings request already used' } })
      .mockResolvedValueOnce({ error: { message: 'Insufficient balance' } })
      .mockResolvedValueOnce({ data: { id: 'other', balances: [], budgets: [] } });
    await expect(service.save(entry)).rejects.toMatchObject({ committed: true });
    await expect(service.save(entry)).rejects.toBeInstanceOf(SavingsError);
    await expect(service.save(entry)).rejects.toThrow('Unconfirmed savings change');
  });
});
