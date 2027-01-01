import { Language } from '../language';
import { AccountPreferences } from './account/account-preferences';
import { AccountMenu } from './account/account-menu';
import { AccountIcon } from './account/account-icon';
import { LoadingHeading } from '../shared/loading-heading';
import { loadingPage, section } from '../shared/loading-page';
import { ReadReservation } from '../shared/read-reservation';
import { DOCUMENT } from '@angular/common';
import { loadSignIn } from './load-sign-in';
import type { PageRead, ReadablePage } from '../shared/page-read';
import { entryStart } from '../shared/startup-read';
import { PageStatus } from '../shared/page-status';
import { retireLoading } from '../shared/page-exit';
import {
  afterRenderEffect,
  Component,
  ElementRef,
  viewChild,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, NavigationStart, Router, RouterLink, RouterOutlet } from '@angular/router';
import { Auth } from './auth';
import { Brand } from '../shared/brand';

@Component({
  imports: [
    AccountMenu,
    AccountIcon,
    LoadingHeading,
    ReadReservation,
    PageStatus,
    Brand,
    MatButtonModule,
    RouterLink,
    RouterOutlet,
  ],
  template: `
    @if (auth.session(); as session) {
      <header class="app-header">
        <div class="app-shell signed-in-header">
          <app-brand />
          <nav i18n-aria-label="@@navigation.main" aria-label="Main">
            <a
              i18n
              routerLink="/"
              [queryParams]="{ currency: currency() }"
              [class.active]="selectedSection() === ''"
              [attr.aria-current]="activeSection() === '' ? 'page' : null"
              >Overview</a
            >
            <a
              i18n
              routerLink="/review"
              [queryParams]="{ currency: currency() }"
              [class.active]="selectedSection() === 'review'"
              [attr.aria-current]="activeSection() === 'review' ? 'page' : null"
              >Net worth</a
            >
            <a
              i18n
              routerLink="/budget"
              [class.active]="selectedSection() === 'budget'"
              [attr.aria-current]="activeSection() === 'budget' ? 'page' : null"
              [queryParams]="{ month: params().get('month') }"
              >Budget</a
            >
            <a
              i18n
              routerLink="/savings"
              [class.active]="selectedSection() === 'savings'"
              [attr.aria-current]="activeSection() === 'savings' ? 'page' : null"
              [queryParams]="{ month: params().get('month'), currency: currency() }"
              >Savings</a
            >
          </nav>
          @for (owner of [session.user.id]; track owner) {
            <app-account-menu
              [active]="selectedSection() === 'profile' || selectedSection() === 'settings'"
            >
              <div class="session-actions">
                @if (failed() && !signingOut()) {
                  <p id="sign-out-error" role="alert">
                    <svg width="17" height="17" viewBox="0 0 20 20" aria-hidden="true">
                      <circle cx="10" cy="10" r="8.3" />
                      <path d="M10 5.8v5.1M10 14v.1" />
                    </svg>
                    <ng-container i18n>Error signing out.</ng-container>
                  </p>
                }
                <button
                  class="logout"
                  type="button"
                  [attr.aria-disabled]="signingOut() || null"
                  [attr.aria-describedby]="failed() && !signingOut() ? 'sign-out-error' : null"
                  (click)="signOut()"
                >
                  <app-account-icon name="exit" />
                  {{ signingOut() ? text.signingOut : failed() ? text.retrySignOut : text.signOut }}
                </button>
              </div>
            </app-account-menu>
          }
        </div>
      </header>
      <main
        id="main-content"
        tabindex="-1"
        class="app-shell read-page"
        [class.continuation]="continued()"
        [class.resolved]="settled()"
        [class.unavailable]="showDive()"
        [style.--read-age]="entryAge() + 'ms'"
      >
        <!-- Destroy private views and pending drafts if another tab switches users. -->
        @for (owner of [session.user.id]; track owner) {
          <app-page-status [read]="status()" [pendingTitle]="pendingTitle()" />
          @if (preview(); as target) {
            <app-loading-heading #previewHeading class="route-preview" [page]="target" />
          }
          <div
            class="route-content"
            [inert]="!!preview() || showDive()"
            [class.covered]="!!preview() || !!pendingTitle()"
          >
            <router-outlet (activate)="page.set($event)" (deactivate)="page.set(null)" />
          </div>
          @if (reservation(); as target) {
            <div
              #line
              class="waterline"
              aria-hidden="true"
              (animate.leave)="retireLoading($event)"
            ></div>
            <app-read-reservation [page]="target" (animate.leave)="retireLoading($event)" />
          }
        }
      </main>
    } @else {
      <div class="public-handoff">
        <div class="public-matte" aria-hidden="true"></div>
        <header class="public-brand"><app-brand /></header>
        <main id="main-content" tabindex="-1" class="app-shell">
          @if (openingFailed()) {
            <div role="alert"><h1 i18n>Couldn’t open Sign in.</h1></div>
            <a i18n matButton href="/sign-in">Try again</a>
          } @else {
            <div role="status"><h1 i18n>Opening sign in…</h1></div>
          }
        </main>
      </div>
    }
  `,
  styleUrl: './signed-in-layout.scss',
})
export class SignedInLayout {
  protected readonly text = {
    signingOut: $localize`Signing out…`,
    retrySignOut: $localize`Retry sign out`,
    signOut: $localize`Sign out`,
  };

  protected readonly retireLoading = retireLoading;
  protected readonly page = signal<Partial<ReadablePage> | null>(null);
  protected readonly auth = inject(Auth);
  private readonly preferences = inject(AccountPreferences);
  private readonly router = inject(Router);
  protected readonly params = toSignal(inject(ActivatedRoute).queryParamMap, { requireSync: true });
  protected readonly currency = computed(() => {
    // A page can default to the only funded currency even without a URL selection.
    const selected = this.page()?.navigationCurrency?.() ?? this.params().get('currency');
    return this.preferences.visible().find((code) => code === selected) ?? null;
  });
  private readonly read = computed(() => this.page()?.pageRead?.() ?? null);
  private readonly entry = this.router.currentNavigation()?.id;
  private readonly previewStart = inject(entryStart, { optional: true })?.() ?? null;
  private readonly enteringWorkspace = computed(
    () => this.previewStart !== null && this.navigationId() === this.entry,
  );
  protected readonly entryAge = computed(() =>
    this.enteringWorkspace() && this.previewStart !== null
      ? performance.now() - this.previewStart
      : 0,
  );
  private readonly current = this.router.currentNavigation;
  private readonly pendingOwner = signal<string | undefined>(undefined);
  private readonly activeUrl = computed(
    () => this.router.lastSuccessfulNavigation()?.finalUrl ?? this.router.parseUrl(this.router.url),
  );
  protected readonly activeSection = computed(() => section(this.activeUrl()));
  private readonly destination = computed(() => {
    const navigation = this.current();
    if (
      !navigation ||
      navigation.id === this.router.lastSuccessfulNavigation()?.id ||
      navigation.id === this.entry ||
      this.owner() !== this.pendingOwner()
    )
      return null;
    const url = navigation.finalUrl ?? navigation.extractedUrl;
    const path = section(url);
    if (!['', 'review', 'budget', 'savings', 'profile', 'settings'].includes(path)) return null;
    return { url, path, page: loadingPage(url, this.preferences.visible()) };
  });
  protected readonly selectedSection = computed(
    () => this.destination()?.path ?? this.activeSection(),
  );
  protected readonly preview = computed(() => {
    const target = this.destination();
    if (
      !target ||
      this.showDive() ||
      target.path === this.activeSection() ||
      this.router.serializeUrl(target.url) === this.router.url
    )
      return null;
    // Keep an active draft available until the existing leave guard decides.
    if (this.page()?.hasPendingEdits?.()) return null;
    return target.page;
  });
  protected readonly status = computed<PageRead | null>(() => {
    const target = this.destination();
    return target ? { phase: 'loading', subject: target.page.title } : this.read();
  });
  // A second unavailable route shares the first dive, even across lazy loading.
  // Keep only the presentation, never the old page's retry callback.
  protected readonly showDive = linkedSignal({
    source: () => ({ phase: this.status()?.phase, owner: this.owner() }),
    computation: ({ phase, owner }, previous): boolean =>
      !!phase &&
      (phase !== 'loading' || (previous?.source.owner === owner && previous?.value === true)),
  });
  protected readonly pendingTitle = computed(() =>
    this.showDive() && this.status()?.phase === 'loading'
      ? (this.destination()?.page ?? loadingPage(this.activeUrl())).title
      : null,
  );
  protected readonly reservation = computed(
    () =>
      this.preview() ??
      (!this.showDive() && this.read()?.phase === 'loading'
        ? loadingPage(this.activeUrl(), this.preferences.visible())
        : null),
  );
  private readonly previewHeading = viewChild('previewHeading');
  private readonly line = viewChild<ElementRef<HTMLElement>>('line');
  private readonly previewId = signal<number | undefined>(undefined);
  private readonly placeholderId = signal<number | undefined>(undefined);
  private readonly navigationId = computed(
    () => this.current()?.id ?? this.router.lastSuccessfulNavigation()?.id,
  );
  protected readonly continued = computed(
    () => !this.preview() && (this.previewId() === this.navigationId() || this.enteringWorkspace()),
  );
  protected readonly settled = computed(
    () => this.placeholderId() === this.navigationId() && !this.status(),
  );

  private readonly document = inject(DOCUMENT);
  protected readonly openingFailed = signal(false);
  protected readonly signingOut = signal(false);
  private readonly owner = computed(() => this.auth.session()?.user.id);
  protected readonly failed = linkedSignal({ source: this.owner, computation: () => false });

  constructor() {
    const language = inject(Language);
    effect(() => {
      // Only switch on account changes here. A profile update from a different
      // tab must not reload this one while someone is editing a balance.
      if (this.owner()) language.apply(untracked(this.preferences.values).fish_language);
    });
    // Only suppress the second entrance if the preview actually painted.
    afterRenderEffect(() => {
      if (this.previewHeading()) this.previewId.set(this.navigationId());
    });
    afterRenderEffect((onCleanup) => {
      const line = this.line()?.nativeElement;
      if (!line) return;
      const id = this.navigationId();
      // Once placeholders have appeared, reveal only the incoming values.
      const delay = 120 - this.entryAge();
      let timer: ReturnType<typeof setTimeout> | undefined;
      if (delay > 0) timer = setTimeout(() => this.placeholderId.set(id), delay);
      else this.placeholderId.set(id);
      // The heading can wrap on phones. Keep the rule on its last edge during exit.
      const measure = () =>
        line.parentElement?.style.setProperty('--rule-top', line.offsetTop + 'px');
      measure();
      const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
      observer?.observe(line.parentElement!);
      onCleanup(() => {
        clearTimeout(timer);
        observer?.disconnect();
      });
    });
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) this.pendingOwner.set(this.owner());
    });
    effect(() => {
      if (!this.auth.session()) {
        void this.router.navigateByUrl('/sign-in').catch(() => {
          if (!this.auth.session()) this.openingFailed.set(true);
        });
      } else {
        this.openingFailed.set(false);
      }
    });
  }
  protected async signOut() {
    if (this.signingOut() || this.page()?.canSignOut?.() === false) return;
    const owner = this.owner();
    this.signingOut.set(true);
    void loadSignIn().catch(() => undefined);
    if (!this.document.head.querySelector('link[data-waterline]')) {
      const preload = this.document.createElement('link');
      preload.rel = 'preload';
      preload.as = 'image';
      preload.href = new URL('waterline.jpg', this.document.baseURI).href;
      preload.setAttribute('fetchpriority', 'low');
      preload.dataset['waterline'] = '';
      this.document.head.append(preload);
    }
    try {
      await this.auth.signOut();
    } catch {
      if (owner === this.owner()) this.failed.set(true);
    } finally {
      this.signingOut.set(false);
    }
  }
}
