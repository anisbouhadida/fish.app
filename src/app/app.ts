import { LoadingHeading } from './shared/loading-heading';
import { loadingPage, section } from './shared/loading-page';
import { Brand } from './shared/brand';
import { LoadError } from './shared/load-error';
import { DOCUMENT } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { NavigationError, NavigationStart, Router, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { entryStart } from './shared/startup-read';
import { ReadReservation } from './shared/read-reservation';

// Count the time the static Overview rule was already visible on a slow reload.
function previewStart() {
  const navigation = performance.getEntriesByType?.('navigation')[0] as
    PerformanceNavigationTiming | undefined;
  return inject(DOCUMENT).querySelector('app-root.boot-overview') && navigation?.domInteractive
    ? navigation.domInteractive
    : performance.now();
}

@Component({
  imports: [ReadReservation, Brand, LoadingHeading, LoadError, RouterOutlet],
  selector: 'app-root',
  providers: [{ provide: entryStart, useFactory: () => signal(previewStart()) }],
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly router = inject(Router);
  protected readonly started = inject(entryStart);
  protected readonly previewAge = computed(() => performance.now() - this.started());
  protected readonly routeReady = this.router.lastSuccessfulNavigation;
  protected readonly onSignIn = computed(() => {
    const url = this.routeReady()?.finalUrl;
    return !!url && section(url) === 'sign-in';
  });
  protected readonly openingWorkspace = computed(() => {
    const navigation = this.router.currentNavigation();
    return this.onSignIn() && !!navigation && section(navigation.extractedUrl) !== 'sign-in';
  });
  private readonly document = inject(DOCUMENT);
  private readonly initialUrl = this.router.parseUrl(
    this.document.location.pathname + this.document.location.search,
  );
  protected readonly entryUrl = computed(() =>
    this.openingWorkspace() ? this.router.currentNavigation()!.extractedUrl : this.initialUrl,
  );
  protected readonly entryPage = computed(() => loadingPage(this.entryUrl()));
  protected readonly entrySection = computed(() => section(this.entryUrl()));
  protected readonly showEntry = computed(
    () =>
      (!this.routeReady() || this.openingWorkspace()) &&
      !this.startupError() &&
      this.entrySection() !== 'sign-in',
  );
  protected readonly entrySubject = computed(() => {
    const entry = this.entryPage();
    return {
      profile: $localize`your profile`,
      settings: $localize`your settings`,
      overview: $localize`your overview`,
      worth: $localize`your net worth`,
      balances: $localize`your balances`,
      history: $localize`your net worth history`,
      receipt: $localize`your saved review`,
      plan: $localize`your budget`,
      actuals: $localize`your actuals`,
      savings: $localize`your savings`,
      emergency: $localize`your emergency fund`,
    }[entry.kind];
  });
  protected readonly startupError = signal(false);

  constructor() {
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.startupError.set(false);
        if (this.onSignIn()) this.started.set(performance.now());
      }
      if (event instanceof NavigationError && !this.routeReady()) this.startupError.set(true);
    });
  }

  protected reload() {
    this.document.location.reload();
  }

  protected skipToContent(event: MouseEvent) {
    event.preventDefault();
    this.document.getElementById('main-content')?.focus();
  }
}
