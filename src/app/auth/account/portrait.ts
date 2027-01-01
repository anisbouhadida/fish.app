import { NgOptimizedImage } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { AccountPreferences, type Preferences } from './account-preferences';

@Component({
  selector: 'app-portrait',
  imports: [NgOptimizedImage],
  host: { 'aria-hidden': 'true', '[class.small]': 'small()' },
  template: `
    @if (choice() === 'Initials') {
      {{ account.initials() }}
    } @else {
      <img [ngSrc]="source()" [width]="size()" [height]="size()" alt="" priority />
    }
  `,
  styles: `
    :host {
      display: grid;
      place-items: center;
      aspect-ratio: 1;
      background: var(--fish-selection);
      color: var(--fish-ink);
      overflow: hidden;
      font-weight: 550;
      letter-spacing: -0.04em;
      line-height: 1;
    }
    img {
      width: 100%;
      height: auto;
      display: block;
    }
    :host(.small) {
      width: 2.25rem;
      font-size: 1rem;
      flex: none;
    }
    :host(.small) img {
      transform: scale(1.25);
      transform-origin: 50% 41%;
    }
    @media (max-width: 43rem) {
      :host(.small) {
        width: 2rem;
      }
    }
  `,
})
export class Portrait {
  readonly small = input(false);
  readonly preview = input<Preferences['fish_portrait']>();
  protected readonly account = inject(AccountPreferences);
  protected readonly choice = computed(() => this.preview() ?? this.account.values().fish_portrait);
  protected readonly size = computed(() => (this.small() ? 112 : 768));
  protected readonly source = computed(
    () => 'portrait-' + this.choice().toLowerCase() + '-' + this.size() + '.webp',
  );
}
