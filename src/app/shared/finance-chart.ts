import { formatDate } from '@angular/common';
import {
  afterRenderEffect,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  LOCALE_ID,
  input,
  linkedSignal,
} from '@angular/core';
import { init, use, type ECharts } from 'echarts/core';
import { BarChart, LineChart } from 'echarts/charts';
import type { ComparisonLine } from './budget-comparison';
import { AriaComponent, GridComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { injectMoney } from './money-display';
import { type Currency } from './money';
import type { HistoryPoint } from './review-comparison';

use([BarChart, LineChart, GridComponent, TooltipComponent, AriaComponent, CanvasRenderer]);

@Component({
  selector: 'app-finance-chart',
  template: '',
  host: {
    '[style.height.px]': 'bars() ? 42 + (bars()?.length ?? 0) * 39 : null',
    '[attr.tabindex]': 'inspectable() ? 0 : null',
    '[attr.role]': 'inspectable() ? "slider" : null',
    '[attr.aria-label]': 'inspectable() ? trendLabel : null',
    '[attr.aria-valuemin]': 'inspectable() ? 1 : null',
    '[attr.aria-valuemax]': 'inspectable() ? points().length : null',
    '[attr.aria-valuenow]': 'inspectable() ? selectedIndex() + 1 : null',
    '[attr.aria-valuetext]': 'inspectable() ? pointLabel(selectedIndex()) : null',
    '(keydown)': 'inspect($event)',
    '(focus)': 'showPoint()',
    '(blur)': 'hidePoint()',
  },
  styles: ':host {display:block; height:var(--finance-chart-height,15rem); min-width:0;}',
})
export class FinanceChart {
  private readonly locale = inject(LOCALE_ID);
  protected readonly trendLabel = $localize`Net worth over time`;
  private readonly money = injectMoney();
  readonly onRenderFailure = input<() => void>();
  readonly points = input<HistoryPoint[]>([]);
  readonly bars = input<ComparisonLine[] | null>(null);
  readonly currency = input.required<Currency>();
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private chart?: ECharts;
  private observer?: ResizeObserver;

  protected readonly inspectable = () => !this.bars() && this.points().length > 0;
  protected readonly selectedIndex = linkedSignal(() => this.points().length - 1);

  protected pointLabel(index: number) {
    const point = this.points()[index];
    if (!point) return '';
    const date = formatDate(point.snapshot.date, 'd MMM y', this.locale);
    return (
      date +
      ' · ' +
      (point.totals ? this.money(point.totals.net, this.currency()) : $localize`No recorded value`)
    );
  }

  protected inspect(event: KeyboardEvent) {
    if (!this.inspectable()) return;
    const index = this.selectedIndex();
    const last = this.points().length - 1;
    const next = {
      ArrowLeft: index - 1,
      ArrowDown: index - 1,
      ArrowRight: index + 1,
      ArrowUp: index + 1,
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    this.selectedIndex.set(Math.min(last, Math.max(0, next)));
    this.showPoint();
  }

  protected showPoint() {
    if (this.inspectable()) {
      this.chart?.dispatchAction({
        type: 'showTip',
        seriesIndex: 0,
        dataIndex: this.selectedIndex(),
      });
    }
  }

  protected hidePoint() {
    if (this.inspectable()) this.chart?.dispatchAction({ type: 'hideTip' });
  }

  constructor() {
    afterRenderEffect(() => {
      try {
        this.render();
      } catch (error) {
        const fallback = this.onRenderFailure();
        if (!fallback) throw error;
        fallback();
      }
    });
    inject(DestroyRef).onDestroy(() => {
      this.observer?.disconnect();
      this.chart?.dispose();
    });
  }

  private render() {
    if (!this.chart) {
      this.chart = init(this.element);
      this.observer = new ResizeObserver(() => this.chart?.resize());
      this.observer.observe(this.element);
    }
    const styles = getComputedStyle(this.element);
    const muted = styles.getPropertyValue('--fish-muted').trim();
    const divider = styles.getPropertyValue('--fish-divider').trim();
    const field = styles.getPropertyValue('--fish-field').trim();
    const planned = styles.getPropertyValue('--chart-planned').trim();
    const actual = styles.getPropertyValue('--chart-actual').trim();
    const trend = styles.getPropertyValue('--chart-trend').trim();
    const currency = this.currency();
    const bars = this.bars();
    if (bars) {
      this.chart.setOption(
        {
          animation: false,
          aria: {
            enabled: true,
            label: {
              description: $localize`Planned and reported amounts in ${currency}:currency:. The comparison table includes all amounts.`,
            },
          },
          grid: { left: 4, right: 12, top: 6, bottom: 8, containLabel: true },
          xAxis: {
            type: 'value',
            minInterval: 1,
            splitNumber: 4,
            axisLine: { lineStyle: { color: muted } },
            splitLine: { lineStyle: { color: divider, type: 'dashed' } },
            axisLabel: {
              hideOverlap: true,
              color: muted,
              formatter: (value: number) => this.money(Math.round(value), null),
            },
          },
          yAxis: {
            type: 'category',
            inverse: true,
            axisTick: { show: false },
            axisLine: { lineStyle: { color: muted } },
            data: bars.map((row) => row.category),
            axisLabel: { width: 95, fontSize: 13, overflow: 'truncate', interval: 0, color: muted },
          },
          tooltip: {
            trigger: 'item',
            renderMode: 'richText',
            confine: true,
            formatter: ({ dataIndex, seriesIndex }: { dataIndex: number; seriesIndex: number }) => {
              const row = bars[dataIndex];
              const value = seriesIndex === 0 ? row.planned : row.actual;
              return value === null
                ? ''
                : (seriesIndex === 0 ? $localize`Planned ` : $localize`Actual `) +
                    this.money(value, currency);
            },
          },
          series: [
            {
              name: $localize`Planned`,
              type: 'bar',
              data: bars.map((row) => row.planned),
              itemStyle: {
                color: planned,
                decal: {
                  symbol: 'rect',
                  dashArrayX: [1, 0],
                  dashArrayY: [3, 3],
                  rotation: -Math.PI / 4,
                  color: '#ffffff80',
                },
              },
              barMaxWidth: 11,
            },
            {
              name: $localize`Actual`,
              type: 'bar',
              data: bars.map((row) => row.actual),
              label: {
                show: true,
                position: 'right',
                color: actual,
                formatter: ({ dataIndex }: { dataIndex: number }) =>
                  bars[dataIndex].actual === 0 ? this.money(0, null) : '',
              },
              itemStyle: { color: actual },
              barMaxWidth: 11,
            },
          ],
        },
        true,
      );
      return;
    }
    const points = this.points();
    const data = points.map((point) => [
      Date.parse(point.snapshot.date),
      point.totals?.net ?? null,
    ]);
    const singleDate = data[0]?.[0] === data.at(-1)?.[0];
    const sameYear =
      points[0]?.snapshot.date.slice(0, 4) === points.at(-1)?.snapshot.date.slice(0, 4);
    const dateFormat = sameYear ? 'd MMM' : 'd MMM yy';
    this.chart.setOption({
      animation: false,
      useUTC: true,
      aria: { enabled: false },
      grid: { left: 8, right: 14, top: 16, bottom: 12, containLabel: true },
      tooltip: {
        trigger: 'item',
        renderMode: 'richText',
        confine: true,
        formatter: ({ dataIndex }: { dataIndex: number }) => this.pointLabel(dataIndex),
      },
      xAxis: {
        type: 'time',
        splitNumber: 4,
        axisTick: { show: false },
        axisLine: { onZero: false, lineStyle: { color: divider } },
        axisLabel: {
          show: !singleDate,
          hideOverlap: true,
          color: muted,
          formatter: (date: number) => formatDate(date, dateFormat, this.locale, 'UTC'),
        },
      },
      yAxis: {
        type: 'value',
        scale: true,
        minInterval: 1,
        splitNumber: 4,
        axisLabel: {
          color: muted,
          formatter: (value: number) => this.money(Math.round(value), null),
        },
        splitLine: { lineStyle: { color: divider, type: 'dashed' } },
      },
      series: [
        {
          name: $localize`Net worth · ${currency}:currency:`,
          type: 'line',
          data,
          symbol: 'circle',
          symbolSize: (_v: unknown, p: { dataIndex: number }) =>
            p.dataIndex === data.length - 1 ? 11 : 5,
          showAllSymbol: true,
          connectNulls: false,
          itemStyle: { color: trend, borderWidth: 2, borderColor: field },
          lineStyle: { width: 3, color: trend },
          areaStyle: {
            opacity: 1,
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(90,86,175,.23)' },
                { offset: 1, color: 'rgba(110,107,191,.01)' },
              ],
            },
          },
        },
      ],
    });
  }
}
