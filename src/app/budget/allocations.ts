import { afterNextRender, Component, ElementRef, inject, Injector, input } from '@angular/core';
import { FormArray, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { allocationKinds } from './budget-model';
import { LineForm, lineForm } from './budget-form';

@Component({
  selector: 'app-allocations',
  imports: [ReactiveFormsModule, MatButtonModule],
  templateUrl: './allocations.html',
  styleUrl: './allocations.scss',
})
export class Allocations {
  readonly lines = input.required<FormArray<LineForm>>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  protected readonly kinds = Object.entries(allocationKinds);

  protected add() {
    this.lines().push(lineForm());
    this.lines().markAsDirty();
    this.focus('.allocation:last-of-type input');
  }

  protected remove(index: number) {
    if (this.lines().at(index).controls.actual.value !== null) return;
    this.lines().removeAt(index);
    this.lines().markAsDirty();
    this.focus('.add-allocation');
  }

  private focus(selector: string) {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
