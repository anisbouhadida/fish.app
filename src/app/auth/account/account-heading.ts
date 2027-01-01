import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageHeading } from '../../shared/page-heading';
import { AccountIcon } from './account-icon';

@Component({
  selector: 'app-account-heading',
  imports: [RouterLink, PageHeading, AccountIcon],
  host: { class: 'page-title' },
  template: `
    <h1 i18n appPageHeading>Account</h1>
    <nav i18n-aria-label aria-label="Account">
      <a routerLink="/profile" [attr.aria-current]="view() === 'profile' ? 'page' : null">
        <app-account-icon name="profile" /> <ng-container i18n>Profile</ng-container>
      </a>
      <a routerLink="/settings" [attr.aria-current]="view() === 'settings' ? 'page' : null">
        <app-account-icon name="settings" /> <ng-container i18n>Settings</ng-container>
      </a>
    </nav>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      flex-wrap: wrap;
      padding-bottom: 1.5rem;
      border-bottom: 1px solid var(--fish-ink);
    }
    h1 {
      margin: 0;
    }
    nav {
      display: flex;
      border: 1px solid var(--fish-control-border);
    }
    a {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      min-height: var(--control-height);
      padding-inline: 1.25rem;
      font-weight: 600;
      text-decoration: none;
      color: var(--fish-muted);
    }
    a[aria-current] {
      background: var(--fish-selection);
      box-shadow: inset 0 -3px var(--fish-ink);
      color: var(--fish-ink);
    }
    @media (hover: hover) {
      a:hover {
        text-decoration: underline;
      }
    }
    @media (max-width: 43rem) {
      :host {
        display: grid;
        justify-content: start;
        padding-bottom: 1rem;
      }
      a {
        padding-inline: 1rem;
      }
    }
  `,
})
export class AccountHeading {
  readonly view = input.required<'profile' | 'settings'>();
}
