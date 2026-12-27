import { DatePipe } from '@angular/common';
import { Component, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { NetWorthData } from '../dashboard/net-worth-data';
import { NetWorthIndicators } from './net-worth-indicators';
import { Breakdown } from '../dashboard/overview/breakdown';
import { FinanceChart } from '../shared/finance-chart';
import { displayMoney } from '../shared/money';
import { displayGoldWeight } from '../shared/gold-weight';
import { holdingReferences } from '../shared/holding-references';
import { holdingDescription } from '../shared/holding-details';
import type { HistoryPoint } from '../shared/review-comparison';
import type { Valuation } from '../shared/net-worth';
import { debts } from '../shared/holding-category';

@Component({
  selector: 'app-net-worth-details',
  imports: [DatePipe, RouterLink, MatButtonModule, Breakdown, FinanceChart, NetWorthIndicators],
  templateUrl: './net-worth-details.html',
  styleUrl: './net-worth-details.scss',
})
export class NetWorthDetails {
  readonly view = input.required<'breakdown' | 'history'>();
  protected readonly worth = inject(NetWorthData);
  protected readonly money = displayMoney;
  protected readonly goldWeight = displayGoldWeight;
  protected readonly references = holdingReferences;
  protected readonly description = holdingDescription;
  protected readonly debts = debts;
  protected readonly expanded = signal<ReadonlySet<string>>(new Set());

  protected isNewHolding(row: HistoryPoint, item: Valuation) {
    const save = row.snapshot.lastSave;
    return !!(
      row.added.includes(item) ||
      (!item.is_closure &&
        save &&
        save.previous !== null &&
        (save.addedHolding === item.holding_id || save.addedHoldings?.includes(item.holding_id)))
    );
  }

  protected retry(event: MouseEvent) {
    const actions = (event.currentTarget as HTMLElement).parentElement;
    actions?.querySelector('a')?.focus();
    this.worth.history.reload();
  }

  protected toggle(id: string) {
    this.expanded.update((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
}
