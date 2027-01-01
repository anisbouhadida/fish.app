import { Dialog, type DialogRef } from '@angular/cdk/dialog';
import { Overlay, type ConnectedPosition } from '@angular/cdk/overlay';
import {
  Component,
  DestroyRef,
  inject,
  input,
  signal,
  TemplateRef,
  ViewContainerRef,
} from '@angular/core';
import { injectMoney, injectNumberFormatter } from '../shared/money-display';
import { type Currency } from '../shared/money';
import type { netWorth } from '../shared/net-worth';
import { PendingAmount } from '../shared/pending-amount';

type Metric = 'solvency' | 'liquidity';

const popoverPositions: ConnectedPosition[] = [
  { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 8 },
  { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -8 },
];

@Component({
  selector: 'app-net-worth-indicators',
  imports: [PendingAmount],
  templateUrl: './net-worth-indicators.html',
  styleUrl: './net-worth-indicators.scss',
})
export class NetWorthIndicators {
  protected readonly text = {
    unavailable: $localize`Unavailable`,
    noAssetsToCompare: $localize`No assets to compare`,
    shareOfAssetsLeftAfter: $localize`Share of assets left after debts`,
  };

  readonly totals = input.required<ReturnType<typeof netWorth>>();
  readonly loading = input(false);
  readonly currency = input.required<Currency>();
  private readonly dialog = inject(Dialog);
  private readonly overlay = inject(Overlay);
  private readonly view = inject(ViewContainerRef);
  private explanation?: DialogRef;
  protected readonly expanded = signal<Metric | null>(null);
  protected readonly money = injectMoney();
  protected readonly percent = injectNumberFormatter({
    style: 'percent',
    maximumFractionDigits: 2,
  });
  protected readonly ratio = injectNumberFormatter({ maximumFractionDigits: 2 });
  protected readonly exampleAmount = injectNumberFormatter({
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.explanation?.close());
  }

  protected equationSign(value: number, digits: number) {
    return Number(value.toFixed(digits)) === value ? '=' : '≈';
  }

  protected openExplanation(
    metric: Metric,
    trigger: HTMLButtonElement,
    template: TemplateRef<unknown>,
  ) {
    this.explanation?.close();
    const compact = trigger.ownerDocument.defaultView?.matchMedia?.(
      '(max-width: 47.5rem), (max-height: 30rem)',
    ).matches;
    const positionStrategy = compact
      ? this.overlay.position().global().centerHorizontally().centerVertically()
      : this.overlay
          .position()
          .flexibleConnectedTo(trigger)
          .withPositions(popoverPositions)
          .withViewportMargin(16)
          .withFlexibleDimensions(false)
          .withPush(true);
    const ref = this.dialog.open(template, {
      id: metric + '-explanation',
      ariaLabelledBy: metric + '-title',
      ariaModal: true,
      backdropClass: compact ? 'cdk-overlay-dark-backdrop' : 'cdk-overlay-transparent-backdrop',
      positionStrategy,
      scrollStrategy: compact
        ? this.overlay.scrollStrategies.block()
        : this.overlay.scrollStrategies.reposition(),
      width: compact ? '26rem' : 'min(26rem, calc(50vw - 48px))',
      maxWidth: 'calc(100% - 32px)',
      viewContainerRef: this.view,
      restoreFocus: trigger,
    });
    this.explanation = ref;
    this.expanded.set(metric);
    ref.closed.subscribe(() => {
      this.explanation = undefined;
      this.expanded.set(null);
    });
  }

  protected closeExplanation() {
    this.explanation?.close();
  }
}
