import { NgOptimizedImage } from '@angular/common';
import { Component, input, signal } from '@angular/core';

const illustrations = {
  empty: 'silk-still.webp',
  loading: 'silk-turn.webp',
  error: 'silk-dive.webp',
} as const;

@Component({
  selector: 'app-silk-state',
  imports: [NgOptimizedImage],
  templateUrl: './silk-state.html',
  styleUrl: './silk-state.scss',
  host: {
    '[attr.data-state]': 'state()',
    '[attr.data-size]': 'size()',
    '[class.illustrated]': 'illustrated()',
  },
})
export class SilkState {
  readonly state = input.required<keyof typeof illustrations>();
  readonly size = input<'standard' | 'compact' | 'large'>('standard');
  readonly illustrated = input(true);
  protected readonly illustrations = illustrations;
  protected readonly loaded = signal<keyof typeof illustrations | null>(null);
  // Follow the outer edge of the fins, leaving the reflection on the surface.
  protected readonly wake =
    'M469 318 C604 276 663 126 475 46 C327 -17 102 46 71 190 C47 302 212 374 385 339 Q432 330 469 318 Z';
}
