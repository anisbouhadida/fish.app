import { afterNextRender, Directive, ElementRef, inject } from '@angular/core';

@Directive({ selector: 'h2[appPageHeading]', host: { tabindex: '-1' } })
export class PageHeading {
  private readonly element = inject<ElementRef<HTMLHeadingElement>>(ElementRef);

  constructor() {
    afterNextRender(() => this.element.nativeElement.focus());
  }
}
