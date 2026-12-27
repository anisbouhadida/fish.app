import {
  afterNextRender,
  Component,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
} from '@angular/core';
import { FormArray, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { SilkState } from '../shared/silk-state';
import { allocationKinds, duplicateCategories } from './budget-model';
import { LineForm, lineForm } from './budget-form';

@Component({
  selector: 'app-allocations',
  imports: [ReactiveFormsModule, MatButtonModule, SilkState],
  templateUrl: './allocations.html',
  host: { '[class.short-viewport]': 'shortViewport()' },
  styleUrl: './allocations.scss',
})
export class Allocations {
  readonly lines = input.required<FormArray<LineForm>>();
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

  protected duplicates() {
    return duplicateCategories(
      this.lines().controls.map((line) => line.controls.category.value.trim()),
    );
  }

  protected add() {
    const line = lineForm();
    this.lines().push(line);
    this.lines().markAsDirty();
    this.toggle(line);
    this.focus('#category-' + (this.lines().length - 1));
  }

  protected remove(index: number) {
    if (this.lines().at(index).controls.actual.value !== null) return;
    const removed = this.lines().at(index);
    this.expanded.update((rows) => new Set([...rows].filter((row) => row !== removed)));
    this.lines().removeAt(index);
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

  revealCategory(field: string) {
    const match = /^category-(\d+)$/.exec(field);
    if (!match) return;
    const line = this.lines().at(Number(match[1]));
    if (line && !this.expanded().has(line)) this.toggle(line);
  }

  private focus(selector: string) {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
