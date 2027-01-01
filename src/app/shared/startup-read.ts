import { InjectionToken, type WritableSignal } from '@angular/core';

// Keep the heading, divider and placeholders on one timeline during route activation.
export const entryStart = new InjectionToken<WritableSignal<number>>('Workspace preview start');
