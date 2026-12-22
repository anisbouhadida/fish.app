import { afterNextRender, Directive, ElementRef, inject } from '@angular/core';

@Directive({ selector: '[appSaveFeedback]', host: { tabindex: '-1' } })
export class SaveFeedback {
  constructor() {
    const message = inject<ElementRef<HTMLElement>>(ElementRef);
    // Disabling the submit button can leave focus on the document. Respect any
    // other control the user moved to while the request was in flight.
    afterNextRender(() => {
      if (document.activeElement === document.body) message.nativeElement.focus();
    });
  }
}
