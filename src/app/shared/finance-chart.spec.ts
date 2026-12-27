import { TestBed } from '@angular/core/testing';
import { FinanceChart } from './finance-chart';

const chart = vi.hoisted(() => ({
  setOption: vi.fn(),
  dispatchAction: vi.fn(),
  resize: vi.fn(),
  dispose: vi.fn(),
}));
vi.mock('echarts/core', () => ({ init: () => chart, use: vi.fn() }));

it('plots actual dates, keeps gaps, resizes and releases chart resources', async () => {
  const disconnect = vi.fn();
  let resize!: () => void;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe() {}
      disconnect = disconnect;
    },
  );
  try {
    const fixture = TestBed.createComponent(FinanceChart);
    const dates = ['2025-01-01', '2025-01-04', '2025-05-01'];
    fixture.componentRef.setInput(
      'points',
      dates.map((date, i) => ({ snapshot: { date }, totals: i === 1 ? null : { net: 1200 } })),
    );
    fixture.componentRef.setInput('currency', 'EUR');
    await fixture.whenStable();
    expect(chart.setOption.mock.calls.at(-1)?.[0].series[0].data).toEqual(
      dates.map((date, i) => [Date.parse(date), i === 1 ? null : 1200]),
    );
    fixture.componentRef.setInput(
      'points',
      [10000000, 10000001].map((net, i) => ({
        snapshot: { date: dates[i] },
        totals: { net },
      })),
    );
    await fixture.whenStable();
    const tick = chart.setOption.mock.calls.at(-1)?.[0].yAxis.axisLabel.formatter;
    expect(tick(10000000)).toBe('100,000.00');
    expect(tick(10000001)).toBe('100,000.01');
    fixture.componentRef.setInput(
      'points',
      [Number.MAX_SAFE_INTEGER - 1, Number.MAX_SAFE_INTEGER].map((net, i) => ({
        snapshot: { date: dates[i] },
        totals: { net },
      })),
    );
    await fixture.whenStable();
    const tooltip = chart.setOption.mock.calls.at(-1)?.[0].tooltip.formatter;
    const values = chart.setOption.mock.calls.at(-1)?.[0].series[0].data;
    expect(values[1][1] - values[0][1]).toBe(1);
    expect(tooltip({ dataIndex: 1 })).toContain('4 Jan 2025');
    expect(tooltip({ dataIndex: 1 })).toContain('EUR 90,071,992,547,409.91');
    const host = fixture.nativeElement as HTMLElement;
    host.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' }));
    await fixture.whenStable();
    expect(host.getAttribute('aria-valuetext')).toContain('1 Jan 2025');
    expect(chart.dispatchAction).toHaveBeenLastCalledWith({
      type: 'showTip',
      seriesIndex: 0,
      dataIndex: 0,
    });
    fixture.componentRef.setInput(
      'bars',
      [33000, null, 0].map((actual, index) => ({
        id: String(index),
        category: 'Category ' + index,
        planned: 30000,
        actual,
      })),
    );
    await fixture.whenStable();
    const bars = chart.setOption.mock.calls.at(-1)?.[0].series;
    expect(bars[0].data).toEqual([30000, 30000, 30000]);
    expect(bars[1].data).toEqual([33000, null, 0]);
    expect(bars[1].label.formatter({ dataIndex: 1 })).toBe('');
    expect(bars[1].label.formatter({ dataIndex: 2 })).toBe('0.00');
    resize();
    expect(chart.resize).toHaveBeenCalled();
    fixture.destroy();
    expect(disconnect).toHaveBeenCalled();
    expect(chart.dispose).toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
