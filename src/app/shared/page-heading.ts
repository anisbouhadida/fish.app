import { Router } from '@angular/router';
import { afterNextRender, Directive, ElementRef, inject } from '@angular/core';

@Directive({ selector: 'h1[appPageHeading]', host: { tabindex: '-1' } })
export class PageHeading {
  private readonly element = inject<ElementRef<HTMLHeadingElement>>(ElementRef);

  constructor() {
    // Keep the first Tab on the skip link for a direct page load.
    const router = inject(Router);
    const navigating = router.currentNavigation();
    const navigation = navigating ?? router.lastSuccessfulNavigation();
    if (navigation?.previousNavigation) {
      afterNextRender(() => {
        // A read can replace the heading after the user has moved into navigation.
        if (
          navigating ||
          document.activeElement === document.body ||
          document.activeElement?.closest('[inert]')
        )
          this.element.nativeElement.focus();
      });
    }
  }
}
