import { NgOptimizedImage } from '@angular/common';
import { Component } from '@angular/core';

@Component({
  selector: 'app-brand',
  imports: [NgOptimizedImage],
  template:
    '<img ngSrc="fish.svg" width="36" height="26" alt="" priority /> <span translate="no">Fish.app</span>',
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      font-size: 1.6875rem;
      font-weight: 700;
      letter-spacing: -0.04em;
      white-space: nowrap;
    }
    img {
      width: 2.25rem;
      height: auto;
    }
    @media (max-width: 43rem) {
      :host {
        font-size: 1.4375rem;
      }
      img {
        width: 1.75rem;
      }
    }
  `,
})
export class Brand {}
