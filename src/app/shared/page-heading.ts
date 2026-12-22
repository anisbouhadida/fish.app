import { Router } from '@angular/router';
import { afterNextRender, Directive, ElementRef, inject } from '@angular/core';

@Directive({ selector: 'h1[appPageHeading]', host: { tabindex: '-1' } })
export class PageHeading {
  private readonly element = inject<ElementRef<HTMLHeadingElement>>(ElementRef);

  constructor() {
    // Keep the first Tab on the skip link for a direct page load.
    const router = inject(Router);
    const navigation = router.currentNavigation() ?? router.lastSuccessfulNavigation();
    if (navigation?.previousNavigation) {
      afterNextRender(() => this.element.nativeElement.focus());
    }
  }
}
