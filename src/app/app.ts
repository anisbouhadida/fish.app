import { DOCUMENT } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { NavigationError, Router, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SilkState } from './shared/silk-state';

@Component({
  imports: [RouterOutlet, SilkState],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly router = inject(Router);
  protected readonly routeReady = this.router.lastSuccessfulNavigation;
  protected readonly startupError = signal(false);
  private readonly document = inject(DOCUMENT);

  constructor() {
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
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
