import { TestBed } from '@angular/core/testing';
import { SupabaseClient } from '../shared/supabase-client';
import { blankPlan, copyPlan, previousMonth } from './budget-model';
import { BudgetConflict, BudgetService } from './budget-service';

describe('BudgetService', () => {
  const rpc = vi.fn();
  beforeEach(() => {
    vi.setSystemTime(new Date(2026, 0, 15));
    rpc.mockReset();
    TestBed.configureTestingModule({
      providers: [BudgetService, { provide: SupabaseClient, useValue: { client: { rpc } } }],
    });
  });
  afterEach(() => vi.useRealTimers());
  it('refuses to create plans for past months', async () => {
    await expect(TestBed.inject(BudgetService).save(blankPlan('2025-12-01'))).rejects.toThrow(
      'past month',
    );
    expect(rpc).not.toHaveBeenCalled();
  });
  it('distinguishes an empty month and a failed read', async () => {
    const service = TestBed.inject(BudgetService);
    rpc
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: null, error: new Error('offline') });
    await expect(service.load('2026-01-01')).resolves.toBeNull();
    await expect(service.load('2026-02-01')).rejects.toThrow('offline');
  });
  it('copies only allocation identities, currency and planned amounts across the year boundary', async () => {
    expect(previousMonth('2026-01')).toBe('2025-12');
    const source = {
      ...blankPlan('2025-12-01'),
      version: 2,
      received_pay: 50000,
      expected_pay: 50000,
      annual_tax: 100,
      lines: [
        {
          id: 'old',
          category_id: 'c',
          category: 'Groceries',
          kind: 'essentials' as const,
          planned: 30000,
          actual: 33000,
        },
      ],
    };
    const copy = copyPlan(source, '2026-01-01');
    expect(copy).toMatchObject({
      version: 0,
      expected_pay: null,
      received_pay: null,
      annual_tax: null,
      lines: [{ category_id: 'c', planned: 30000, actual: null }],
    });
    expect(copy.lines[0].id).not.toBe('old');
    copy.lines[0].planned = 31000;
    expect(source.lines[0].planned).toBe(30000);
    rpc.mockResolvedValue({ data: 1, error: null });
    await TestBed.inject(BudgetService).save(copy);
    expect(rpc.mock.calls[0][1].p_lines[0]).toMatchObject({ category_id: 'c', planned: 31000 });
  });
  it('retries actuals with the same key and sends explicit clears and zero', async () => {
    const changes = [
      { id: 'one', actual: null },
      { id: 'two', actual: 0 },
    ];
    rpc.mockRejectedValueOnce(new Error('lost')).mockResolvedValue({ data: 2, error: null });
    const service = TestBed.inject(BudgetService);
    await expect(service.report('2026-01-01', 1, changes)).rejects.toThrow();
    await expect(service.report('2026-01-01', 1, changes)).resolves.toBe(2);
    expect(rpc.mock.calls[0]).toEqual(rpc.mock.calls[1]);
    expect(rpc.mock.calls[0][1].p_changes).toEqual(changes);
  });
  it('maps the plan and preserves reported zero separately from a missing actual', async () => {
    const plan = blankPlan('2026-01-01');
    const line = {
      id: 'a',
      category_id: 'c',
      category: 'Rent',
      kind: 'essentials',
      planned: 185000,
      actual: 0,
    };
    rpc.mockResolvedValue({
      data: [
        {
          ...plan,
          expected_pay: 220000,
          received_pay: 0,
          annual_tax: 240000,
          version: 1,
          lines: [line, { ...line, id: 'b', actual: null }],
        },
      ],
      error: null,
    });
    expect(await TestBed.inject(BudgetService).load(plan.month)).toMatchObject({
      received_pay: 0,
      lines: [line, { actual: null }],
    });
  });
  it('reuses the request on a lost response, excludes actuals and rejects stale versions', async () => {
    const service = TestBed.inject(BudgetService);
    const plan = {
      ...blankPlan('2026-01-01'),
      version: 1,
      lines: [
        {
          id: 'r',
          category_id: 'c',
          category: 'Rent',
          kind: 'essentials' as const,
          planned: 185000,
          actual: 0,
        },
      ],
    };
    rpc
      .mockRejectedValueOnce(new Error('lost'))
      .mockResolvedValueOnce({ data: 1, error: null })
      .mockResolvedValueOnce({
        data: null,
        error: { message: 'Budget changed. Reload the month.' },
      });
    await expect(service.save(plan)).rejects.toThrow();
    await expect(service.save(plan)).resolves.toBe(1);
    expect(rpc.mock.calls[0]).toEqual(rpc.mock.calls[1]);
    expect(rpc.mock.calls[0][1].p_lines).toEqual([
      { id: 'r', category: 'Rent', kind: 'essentials', planned: 185000 },
    ]);
    await expect(service.save(plan)).rejects.toThrow(BudgetConflict);
  });
});
