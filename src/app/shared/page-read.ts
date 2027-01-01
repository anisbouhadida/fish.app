import type { Currency } from './money';
import { effect, linkedSignal, signal, type Signal } from '@angular/core';

// Disable retry immediately, but avoid flashing progress text on a quick response.
export function delayedRetry(retrying: () => boolean) {
  const visible = signal(false);
  effect((onCleanup) => {
    visible.set(false);
    if (!retrying()) return;
    const timer = setTimeout(() => visible.set(true), 160);
    onCleanup(() => clearTimeout(timer));
  });
  return visible.asReadonly();
}

// A null read means the route can render its content, including an empty result.
export type PageRead = { subject: string } & (
  { phase: 'loading'; retry?: never } | { phase: 'error' | 'retrying'; retry: () => void }
);

export interface ReadablePage {
  pageRead: Signal<PageRead | null>;
  navigationCurrency?: Signal<Currency>;
  hasPendingEdits?(): boolean;
  canSignOut?(): boolean;
}

export function pageRead(
  subject: string,
  loading: boolean,
  failed: boolean,
  retry: () => void,
): PageRead | null {
  if (failed) return { subject, phase: loading ? 'retrying' : 'error', retry };
  return loading ? { subject, phase: 'loading' } : null;
}

// Independent reads share a screen only until the first usable result.
// Hold the retry action in place while all failed requests are retried.
export function resourcePage(
  subject: () => string,
  retry: () => void,
  ...reads: { error(): unknown; isLoading(): boolean }[]
) {
  return linkedSignal({
    source: () => ({
      subject: subject(),
      states: reads.map((read) =>
        read.isLoading() ? 'pending' : read.error() ? 'failed' : 'ready',
      ),
    }),
    computation: ({ subject, states }, previous): PageRead | null => {
      if (states.includes('ready')) return null;
      const last = previous?.value;
      const retrying = last?.subject === subject && last.phase !== 'loading';
      const loading = states.includes('pending');
      return pageRead(subject, loading, !loading || retrying, retry);
    },
  });
}
