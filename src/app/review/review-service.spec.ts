import { TestBed } from '@angular/core/testing';
import { SupabaseClient } from '../shared/supabase-client';
import { ReviewService } from './review-service';

describe('ReviewService', () => {
  const rpc = vi.fn();
  beforeEach(() => {
    rpc.mockReset();
    TestBed.configureTestingModule({
      providers: [ReviewService, { provide: SupabaseClient, useValue: { client: { rpc } } }],
    });
  });

  it('retries an individual save with the original outcome and request ID', async () => {
    const service = TestBed.inject(ReviewService);
    const item = { name: 'Cash', currency: 'EUR', category: 'cash', amount: 0 } as const;
    const outcome = {
      holding_id: 'cash',
      entry_id: 'entry',
      previous_net: null,
      resulting_net: 0,
      affects_current: true,
    };
    rpc
      .mockRejectedValueOnce(new Error('Response lost'))
      .mockResolvedValue({ data: outcome, error: null });
    await expect(service.saveHolding('2026-03-01', item, 'request')).rejects.toThrow();
    await expect(service.saveHolding('2026-03-01', item, 'request')).resolves.toEqual(outcome);
    expect(rpc.mock.calls[0]).toEqual(rpc.mock.calls[1]);
  });

  it('rejects unsafe amounts returned by the API', async () => {
    rpc.mockReturnValue({
      range: async () => ({
        data: [{ amount: Number.MAX_SAFE_INTEGER + 1 }],
        count: 1,
        error: null,
      }),
    });
    await expect(TestBed.inject(ReviewService).load('2026-03-01')).rejects.toThrow(RangeError);
  });

  it('retrieves every page, including unvalued holdings', async () => {
    const row = { name: 'Wallet', category: 'cash', currency: 'EUR', amount: 0 };
    const range = vi
      .fn()
      .mockResolvedValueOnce({ data: [row], count: 2, error: null })
      .mockResolvedValueOnce({
        data: [{ ...row, amount: null, entry_id: null, valuation_date: null }],
        count: 2,
        error: null,
      });
    rpc.mockReturnValue({ range });
    const data = await TestBed.inject(ReviewService).load('2025-01-01');
    expect(data.map((item) => item.amount)).toEqual([0, null]);
    expect(range.mock.calls[1][0]).toBe(1);
  });

  it('sends both expected entry versions and maps a stale balance', async () => {
    rpc.mockResolvedValue({ error: { message: 'Holding balance changed' } });
    const service = TestBed.inject(ReviewService);
    const item = {
      holding_id: 'loan',
      amount: 0,
      is_closure: true,
      expected_entry_id: 'old',
      expected_date_entry_id: 'earlier',
    };
    await expect(service.saveHolding('2026-01-01', item, 'request')).rejects.toMatchObject({
      field: 'stale',
    });
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_item: item, p_request_id: 'request' });
  });
  it('distinguishes server rejection from an uncertain or already committed request', async () => {
    const service = TestBed.inject(ReviewService);
    const item = { name: 'Cash', amount: 0 } as const;
    for (const failure of [
      { message: 'Invalid holding valuation', code: 'P0001' },
      { message: 'constraint rejected the value', code: '23514' },
    ]) {
      rpc.mockResolvedValueOnce({ error: failure });
      await expect(service.saveHolding('2026-12-23', item, 'request')).rejects.toMatchObject({
        message: 'Check the holding details and valuation, then save again.',
      });
    }
    rpc.mockResolvedValueOnce({
      error: { message: 'Request ID already used for a different holding' },
    });
    await expect(service.saveHolding('2026-12-23', item, 'request')).rejects.toMatchObject({
      field: 'request',
    });
    const transport = { message: 'Connection lost', code: '' };
    rpc.mockResolvedValueOnce({ error: transport });
    await expect(service.saveHolding('2026-12-23', item, 'request')).rejects.toBe(transport);
  });

  it('distinguishes the first history entry from a previous zero', async () => {
    rpc.mockReturnValue({
      range: async () => ({
        count: 2,
        error: null,
        data: [
          { previous_amount: 0, amount: 50 },
          { previous_amount: null, amount: 0 },
        ],
      }),
    });
    const history = await TestBed.inject(ReviewService).history('cash');
    expect(history.map((row) => row.previous_amount)).toEqual([0, null]);
  });
});
