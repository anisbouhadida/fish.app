import { PageHeading } from './page-heading';
import { delayedRetry } from './page-read';
import { NgOptimizedImage } from '@angular/common';
import {
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import type { FishDive } from './fish-dive';

@Component({
  imports: [PageHeading, NgOptimizedImage, MatButtonModule],
  selector: 'app-load-error',
  host: {
    '(window:pagehide)': 'rememberPose()',
    '[class.pending]': '!!pendingTitle()',
  },
  styleUrl: './load-error.scss',
  template: `
    <div class="art" aria-hidden="true">
      @if (fallback()) {
        <img ngSrc="silk-dive.webp" width="660" height="440" alt="" priority />
      } @else {
        <canvas #canvas width="660" height="440"></canvas>
        <img
          #fish
          ngSrc="silk-still.webp"
          width="660"
          height="440"
          alt=""
          priority
          hidden
          (load)="animate(canvas, fish)"
          (error)="fallback.set(true)"
        />
      }
    </div>
    <div role="status" aria-atomic="true">
      <h1 appPageHeading>
        @if (pendingTitle(); as title) {
          <span><span i18n class="sr-status">Loading </span>{{ title }}</span>
        } @else {
          <span i18n>We couldn’t load {{ subject() }}</span>
        }
      </h1>
      <p i18n>Try again now or come back in a few minutes.</p>
    </div>
    <button
      matButton="filled"
      type="button"
      [class.busy]="showRetryProgress()"
      [attr.aria-disabled]="retrying() || !!pendingTitle() || null"
      [inert]="!!pendingTitle()"
      (click)="tryAgain()"
    >
      {{ showRetryProgress() ? text.tryingAgain : text.tryAgain }}
    </button>
    <span class="sr-status" role="status">{{ showRetryProgress() ? text.tryingAgain : '' }}</span>
  `,
})
export class LoadError {
  protected readonly text = {
    tryingAgain: $localize`Trying again…`,
    tryAgain: $localize`Try again`,
  };

  readonly subject = input.required<string>();
  readonly pendingTitle = input<string | null>(null);
  readonly retrying = input(false);
  readonly retry = output<void>();
  protected readonly showRetryProgress = delayedRetry(this.retrying);
  protected readonly fallback = signal(false);
  private readonly dive = signal<FishDive | null>(null);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  private recoveryTarget: HTMLElement | null = null;

  constructor() {
    effect(() => this.dive()?.setRetrying(this.retrying()));
    this.destroyRef.onDestroy(() => {
      this.dive()?.destroy();
      // Restore focus only if retry removed the focused control. Navigation
      // and any control the user moved to during the request take priority.
      const target = this.recoveryTarget;
      if (!target) return;
      queueMicrotask(() => {
        if (
          target.isConnected &&
          (document.activeElement === document.body || this.host.contains(document.activeElement))
        ) {
          const page = target.closest('main') ?? target;
          page.querySelector<HTMLElement>('h1:not(app-load-error h1), h2[tabindex]')?.focus();
        }
      });
    });
  }

  protected tryAgain() {
    if (this.retrying() || this.pendingTitle()) return;
    this.recoveryTarget = this.host.parentElement;
    // Even a synchronous failure should acknowledge the press.
    this.dive()?.submerge();
    this.retry.emit();
  }

  // Only the public illustration and fixed UI labels can cross a document reload.
  // Never serialize the page, a URL, account identifiers or financial data.
  protected rememberPose() {
    const dive = this.dive();
    if (!dive || this.retrying() || this.pendingTitle() || !this.host.closest('#main-content'))
      return;
    try {
      sessionStorage.setItem(
        'fish:pose',
        JSON.stringify({
          time: Date.now(),
          subject: this.subject(),
          age: dive.age(),
          art: this.host.querySelector('canvas')?.toDataURL(),
        }),
      );
    } catch {
      // Storage is optional. A regular cold start is always safe.
    }
  }

  protected async animate(canvas: HTMLCanvasElement, image: HTMLImageElement) {
    try {
      const { fishDive } = await import('./fish-dive');
      if (this.destroyRef.destroyed) return;
      const context = canvas.getContext('2d');
      if (context) {
        const preview = document.getElementById('reload-pose');
        const age =
          preview?.dataset['subject'] === this.subject() ? Number(preview.dataset['age']) : 0;
        this.dive.set(fishDive(context, image, age));
        preview?.remove();
        return;
      }
    } catch {
      // An unavailable animation chunk or blocked canvas must never prevent retry.
    }
    this.fallback.set(true);
  }
}
