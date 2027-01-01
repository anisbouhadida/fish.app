import { DOCUMENT, inject, LOCALE_ID, Service } from '@angular/core';
import type { Preferences } from './auth/account/account-preferences';

@Service()
export class Language {
  private readonly document = inject(DOCUMENT);
  private readonly current = inject(LOCALE_ID);

  // Angular resolves messages once. Keep only a tab-local hint for the next
  // bootstrap. The signed-in account always takes precedence over the hint.
  apply(language: Preferences['fish_language']) {
    if (this.current.startsWith(language)) return;
    const window = this.document.defaultView;
    if (!window) return;
    try {
      window.sessionStorage.setItem('fish:language', language);
    } catch {
      // A blocked storage write must never cause a reload loop.
      return;
    }
    window.location.reload();
  }
}
