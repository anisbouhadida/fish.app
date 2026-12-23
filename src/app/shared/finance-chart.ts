import { formatDate } from '@angular/common';
import { afterRenderEffect, Component, DestroyRef, ElementRef, inject, input } from '@angular/core';
import { init, use, type ECharts } from 'echarts/core';
import { BarChart, LineChart } from 'echarts/charts';
import type { ComparisonLine } from './budget-comparison';
import { AriaComponent, GridComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { displayMoney, type Currency } from './money';
import type { HistoryPoint } from './review-comparison';

use([BarChart, LineChart, GridComponent, TooltipComponent, AriaComponent, CanvasRenderer]);

@Component({
  selector: 'app-finance-chart',
  template: '',
  host: { '[style.height.px]': 'bars() ? 60 + (bars()?.length ?? 0) * 56 : null' },
  styles: ':host {display:block; height:15rem; min-width:0;}',
})
export class FinanceChart {
  readonly points = input<HistoryPoint[]>([]);
  readonly bars = input<ComparisonLine[] | null>(null);
  readonly currency = input.required<Currency>();
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private chart?: ECharts;
  private observer?: ResizeObserver;

  constructor() {
    afterRenderEffect(() => {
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
                description:
                  'Planned and reported amounts in ' +
                  currency +
                  '. The comparison table includes all amounts.',
              },
            },
            grid: { left: 4, right: 12, top: 10, bottom: 12, containLabel: true },
            xAxis: {
              type: 'value',
              minInterval: 1,
              splitNumber: 3,
              axisLine: { lineStyle: { color: muted } },
              splitLine: { lineStyle: { color: divider } },
              axisLabel: {
                hideOverlap: true,
                color: muted,
                formatter: (value: number) => displayMoney(Math.round(value), null),
              },
            },
            yAxis: {
              type: 'category',
              inverse: true,
              axisLine: { lineStyle: { color: muted } },
              data: bars.map((row) => row.category),
              axisLabel: { width: 95, overflow: 'truncate', interval: 0, color: muted },
            },
            tooltip: {
              trigger: 'item',
              renderMode: 'richText',
              confine: true,
              formatter: ({
                dataIndex,
                seriesIndex,
              }: {
                dataIndex: number;
                seriesIndex: number;
              }) => {
                const row = bars[dataIndex];
                const value = seriesIndex === 0 ? row.planned : row.actual;
                return value === null
                  ? ''
                  : (seriesIndex === 0 ? 'Planned ' : 'Actual ') + displayMoney(value, currency);
              },
            },
            series: [
              {
                name: 'Planned',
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
                barMaxWidth: 15,
              },
              {
                name: 'Actual',
                type: 'bar',
                data: bars.map((row) => row.actual),
                label: {
                  show: true,
                  position: 'right',
                  color: actual,
                  formatter: ({ dataIndex }: { dataIndex: number }) =>
                    bars[dataIndex].actual === 0 ? '0.00' : '',
                },
                itemStyle: { color: actual },
                barMaxWidth: 15,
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
      this.chart.setOption({
        animation: false,
        useUTC: true,
        aria: {
          enabled: true,
          label: {
            description: `Net worth in ${currency} by recorded date. Exact values are in the net worth history table.`,
          },
        },
        grid: { left: 8, right: 14, top: 16, bottom: 12, containLabel: true },
        tooltip: {
          trigger: 'item',
          renderMode: 'richText',
          confine: true,
          formatter: ({ dataIndex }: { dataIndex: number }) => {
            const point = points[dataIndex];
            return point.totals
              ? formatDate(point.snapshot.date, 'd MMM y', 'en') +
                  '\n' +
                  displayMoney(point.totals.net, currency)
              : '';
          },
        },
        xAxis: {
          type: 'time',
          splitNumber: 4,
          axisTick: { show: false },
          axisLine: { onZero: false, lineStyle: { color: divider } },
          axisLabel: { show: !singleDate, hideOverlap: true, color: muted },
        },
        yAxis: {
          type: 'value',
          scale: true,
          minInterval: 1,
          splitNumber: 4,
          axisLabel: {
            color: muted,
            formatter: (value: number) => displayMoney(Math.round(value), null),
          },
          splitLine: { lineStyle: { color: divider, type: 'dashed' } },
        },
        series: [
          {
            name: `Net worth · ${currency}`,
            type: 'line',
            data,
            symbol: 'circle',
            symbolSize: 9,
            showAllSymbol: true,
            connectNulls: false,
            itemStyle: { color: trend, borderWidth: 2, borderColor: field },
            lineStyle: { width: 3, color: trend },
            areaStyle: { opacity: 0.07, color: trend },
          },
        ],
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.observer?.disconnect();
      this.chart?.dispose();
    });
  }
}
