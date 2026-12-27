import { Component, effect, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Auth } from './auth';
import { Brand } from '../shared/brand';

@Component({
  imports: [Brand, MatButtonModule, RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    @if (auth.session(); as session) {
      <header class="app-header">
        <div class="app-shell signed-in-header">
          <app-brand />
          <nav aria-label="Main">
            <a
              routerLink="/"
              routerLinkActive="active"
              [routerLinkActiveOptions]="{
                paths: 'exact',
                queryParams: 'ignored',
                matrixParams: 'ignored',
                fragment: 'ignored',
              }"
              ariaCurrentWhenActive="page"
              >Overview</a
            >
            <a routerLink="/review" routerLinkActive="active" ariaCurrentWhenActive="page"
              >Net worth</a
            >
            <a routerLink="/budget" routerLinkActive="active" ariaCurrentWhenActive="page"
              >Budget</a
            >
          </nav>
          <button matButton type="button" [disabled]="signingOut()" (click)="signOut()">
            Sign out
          </button>
        </div>
      </header>
      <main id="main-content" tabindex="-1" class="app-shell">
        @if (error()) {
          <p role="alert">{{ error() }}</p>
        }
        <!-- Destroy private views and pending drafts if another tab switches users. -->
        @for (owner of [session.user.id]; track owner) {
          <router-outlet />
        }
      </main>
    }
  `,
  styles: `
    .signed-in-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      column-gap: clamp(1.5rem, 5vw, 6rem);
      min-height: 4.5rem;
    }
    nav {
      align-self: stretch;
      display: flex;
      flex-wrap: wrap;
      align-items: stretch;
      gap: var(--space-6);
    }
    a {
      display: flex;
      align-items: center;
      min-height: var(--control-height);
      color: var(--fish-ink);
      text-decoration: none;
      border-bottom: 3px solid transparent;
      padding-top: 3px;
    }
    a.active {
      font-weight: 600;
      border-bottom-color: currentColor;
    }
    a:hover {
      text-decoration: underline;
    }
    button {
      margin-inline-start: auto;
    }
    [role='alert'] {
      color: var(--fish-error);
    }
    @media (max-width: 43rem) {
      .signed-in-header {
        column-gap: var(--space-2);
        padding-top: var(--space-2);
      }
      app-brand {
        flex-basis: 100%;
      }
      nav {
        gap: var(--space-3);
      }
      button {
        padding-inline: var(--space-1);
      }
    }
    @media (max-width: 22rem) {
      nav {
        gap: var(--space-2);
        font-size: var(--meta-size);
      }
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
