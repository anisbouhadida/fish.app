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
    rpc.mockResolvedValue({ data: [{ amount: Number.MAX_SAFE_INTEGER + 1 }], error: null });
    await expect(TestBed.inject(ReviewService).load('2026-03-01')).rejects.toThrow(RangeError);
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
});
