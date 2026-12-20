import { TestBed } from '@angular/core/testing';
import { SupabaseClient } from '../shared/supabase-client';
import { ReviewService, ReviewValidationError } from './review-service';

describe('ReviewService', () => {
  const rpc = vi.fn();
  beforeEach(() => {
    rpc.mockReset();
    TestBed.configureTestingModule({
      providers: [ReviewService, { provide: SupabaseClient, useValue: { client: { rpc } } }],
    });
  });

  it('retries the same draft with the original request ID', async () => {
    const service = TestBed.inject(ReviewService);
    const items = [{ name: 'Cash', currency: 'EUR', category: 'cash', amount: 0 }] as const;
    rpc
      .mockRejectedValueOnce(new Error('Response lost'))
      .mockResolvedValue({ data: 'saved', error: null });
    await expect(service.save('2026-03-01', [...items])).rejects.toThrow();
    await expect(service.save('2026-03-01', [...items])).resolves.toBe('saved');
    expect(rpc.mock.calls[0]).toEqual(rpc.mock.calls[1]);
    await service.save('2026-03-01', [{ ...items[0], amount: 1 }]);
    expect(rpc.mock.calls[2][1].p_request_id).not.toEqual(rpc.mock.calls[0][1].p_request_id);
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

  it('distinguishes an outdated carried balance from a transient failure', async () => {
    rpc.mockResolvedValue({
      error: { message: 'Carried balance has changed. Reload the review.' },
    });
    await expect(
      TestBed.inject(ReviewService).save('2026-03-01', [
        { holding_id: 'account', entry_id: 'old' },
      ]),
    ).rejects.toThrow(ReviewValidationError);
  });

  it('sends the original entry versions on an edited closure and maps a stale checklist', async () => {
    rpc.mockResolvedValue({ error: { message: 'Checklist changed. Reload the review.' } });
    const service = TestBed.inject(ReviewService);
    const items = [{ holding_id: 'loan', amount: 0, is_closure: true }];
    await expect(service.save('2026-01-01', items, ['old'])).rejects.toThrow(ReviewValidationError);
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_expected_entries: ['old'], p_items: items });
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
