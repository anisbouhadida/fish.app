import { Component, effect, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Auth } from './auth';

@Component({
  imports: [MatButtonModule, RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    @if (auth.session(); as session) {
      <nav aria-label="Main">
        <a
          routerLink="/"
          routerLinkActive="active"
          [routerLinkActiveOptions]="{ exact: true }"
          ariaCurrentWhenActive="page"
          >Overview</a
        >
        <a routerLink="/review" routerLinkActive="active" ariaCurrentWhenActive="page">Review</a>
        <a routerLink="/budget" routerLinkActive="active" ariaCurrentWhenActive="page">Budget</a>
        <button matButton type="button" [disabled]="signingOut()" (click)="signOut()">
          Sign out
        </button>
      </nav>
      @if (error()) {
        <p role="alert">{{ error() }}</p>
      }
      <!-- Destroy private views and pending drafts if another tab switches users. -->
      @for (owner of [session.user.id]; track owner) {
        <router-outlet />
      }
    }
  `,
  styles: `
    nav {
      display: flex;
      align-items: center;
      gap: clamp(12px, 4vw, 32px);
      flex-wrap: wrap;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
      margin-bottom: 2rem;
    }
    a {
      padding: 14px 0;
      font-weight: 600;
      color: var(--mat-sys-on-surface-variant);
      text-decoration: none;
      border-bottom: 3px solid transparent;
    }
    a.active,
    a:hover {
      color: var(--mat-sys-primary);
      border-color: currentColor;
    }
    button {
      margin-left: auto;
    }
  `,
})
export class SignedInLayout {
  protected readonly auth = inject(Auth);
  private readonly router = inject(Router);
  protected readonly signingOut = signal(false);
  protected readonly error = signal('');
  constructor() {
    effect(() => {
      if (!this.auth.session()) void this.router.navigateByUrl('/sign-in');
    });
  }
  protected async signOut() {
    if (this.signingOut()) return;
    this.signingOut.set(true);
    this.error.set('');
    try {
      await this.auth.signOut();
    } catch {
      this.error.set('Could not sign out. Please try again.');
    } finally {
      this.signingOut.set(false);
    }
  }
}
