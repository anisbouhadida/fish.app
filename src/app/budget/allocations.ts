import { CategoryPages, CategoryPageControls } from './category-pages';
import {
  afterNextRender,
  Component,
  ElementRef,
  inject,
  Injector,
  linkedSignal,
  input,
  output,
  signal,
} from '@angular/core';
import { injectMoney } from '../shared/money-display';
import { FormArray, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { allocationKinds, duplicateCategories } from './budget-model';
import { LineForm, lineForm } from './budget-form';

@Component({
  selector: 'app-allocations',
  imports: [CategoryPageControls, ReactiveFormsModule, MatButtonModule],
  templateUrl: './allocations.html',
  host: { '[class.short-viewport]': 'shortViewport()' },
  styleUrls: ['./allocations.scss', './allocation-rows.scss'],
})
export class Allocations {
  protected readonly text = {
    newAllocation: $localize`New allocation`,
    notApplicable: $localize`Not applicable`,
    notReported: $localize`Not reported`,
  };

  readonly lines = input.required<FormArray<LineForm>>();
  // Keep the current search results stable while a category is being renamed.
  private readonly rows = linkedSignal(() => this.lines().controls.slice());
  protected readonly categories = new CategoryPages(() =>
    this.rows().map((line) => line.controls.category.value),
  );
  readonly shortViewport = input(false);
  readonly currency = input.required<'EUR' | 'DZD'>();
  readonly summaryRequested = output<void>();
  readonly errorField = input('');
  readonly errorMessage = input('');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  protected readonly allocationKinds = allocationKinds;
  protected readonly expanded = signal(new Set<LineForm>());
  protected readonly kinds = Object.entries(allocationKinds);

  protected readonly money = injectMoney();

  protected duplicates() {
    return duplicateCategories(
      this.lines().controls.map((line) => line.controls.category.value.trim()),
    );
  }

  add() {
    const line = lineForm();
    this.lines().push(line);
    this.rows.set(this.lines().controls.slice());
    this.categories.reveal(this.lines().length - 1);
    this.lines().markAsDirty();
    this.toggle(line);
    this.focus('#category-' + (this.lines().length - 1));
  }

  protected remove(index: number) {
    if (this.lines().at(index).controls.actual.value !== null) return;
    const removed = this.lines().at(index);
    this.expanded.update((rows) => new Set([...rows].filter((row) => row !== removed)));
    this.lines().removeAt(index);
    this.rows.set(this.lines().controls.slice());
    if (!this.categories.enabled()) this.categories.reveal(0);
    this.lines().markAsDirty();
    this.focus('.add-allocation');
  }

  protected toggle(line: LineForm) {
    this.expanded.update((rows) => {
      const next = new Set(rows);
      if (next.has(line)) next.delete(line);
      else next.add(line);
      return next;
    });
  }

  focusAmount(index: number) {
    const line = this.lines().at(index);
    if (!line) return;
    this.categories.reveal(index);
    this.focus('#planned-' + index);
  }
  revealField(field: string) {
    const match = /^(category|planned)-(\d+)$/.exec(field);
    if (!match) return;
    const index = Number(match[2]);
    this.categories.reveal(index);
    if (match[1] !== 'category') return;
    const line = this.lines().at(index);
    if (line && !this.expanded().has(line)) this.toggle(line);
  }

  private focus(selector: string) {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }

  protected plannedAmountForLabel(label: string, position: number, currency: string) {
    return $localize`Planned amount for ${label}:label:, allocation ${position}:position:, ${currency}:currency:`;
  }
  protected detailsForLabel(label: string, position: number) {
    return $localize`Details for ${label}:label:, allocation ${position}:position:`;
  }
  protected removeAllocationLabel(position: number) {
    return $localize`Remove allocation ${position}:position:`;
  }
}
