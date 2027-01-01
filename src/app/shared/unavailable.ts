import { Component } from '@angular/core';

@Component({
  selector: 'app-unavailable',
  template: `<span aria-hidden="true"></span><span i18n class="label">Unavailable</span>`,
  styles: `
    [aria-hidden] {
      display: inline-block;
      width: 1.05em;
      border-top: max(2px, 0.08em) solid var(--fish-control-border);
      vertical-align: middle;
      transform: translateY(-0.06em);
    }
    .label {
      position: absolute;
      clip-path: inset(50%);
      width: 1px;
      height: 1px;
      overflow: hidden;
    }
  `,
})
export class Unavailable {}
