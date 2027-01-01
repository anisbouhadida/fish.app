import { Component, input } from '@angular/core';

const paths = {
  profile: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-1a7 6 0 0 1 7-6h2a7 6 0 0 1 7 6v1',
  settings:
    'M10 3h4l.6 2.4 2 1.2 2.4-.7 2 3.4-1.8 1.7v2l1.8 1.7-2 3.4-2.4-.7-2-1.2L14 21h-4l-.6-2.4-2-1.2-2.4.7-2-3.4L4.8 13v-2L3 9.3l2-3.4 2.4.7 2-1.2ZM15.3 12a3.3 3.3 0 1 1-6.6 0 3.3 3.3 0 0 1 6.6 0Z',
  camera: 'M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  edit: 'm4 16 12-12a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L8 20l-5 1ZM14 6l4 4',
  check: 'm4 12 5 5L20 6',
  next: 'm9 5 7 7-7 7',
  down: 'm6 9 6 6 6-6',
  close: 'M5 5l14 14M5 19 19 5',
  exit: 'M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5',
  Light:
    'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  Dark: 'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z',
  System: 'M3 4h18v13H3ZM8 21h8m-4-4v4',
};
@Component({
  selector: 'app-account-icon',
  host: { 'aria-hidden': 'true' },
  styles: ':host {display:inline-flex;flex:none}',
  template: `<svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.7"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path [attr.d]="icons[name()]" />
  </svg>`,
})
export class AccountIcon {
  readonly name = input.required<keyof typeof paths>();
  protected readonly icons = paths;
}
