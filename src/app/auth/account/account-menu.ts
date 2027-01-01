import { Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AccountIcon } from './account-icon';
import { AccountPreferences } from './account-preferences';
import { Portrait } from './portrait';

@Component({
  selector: 'app-account-menu',
  imports: [AccountIcon, Portrait, RouterLink, RouterLinkActive],
  host: {
    '(document:click)': 'dismissOutside($event)',
    '(document:focusin)': 'dismissOutside($event)',
    '(keydown.escape)': 'close()',
  },
  styleUrl: './account-menu.scss',
  template: `
    <button
      #trigger
      type="button"
      class="trigger"
      [class.active]="active()"
      [attr.aria-label]="accountMenuForLabel(account.name())"
      aria-controls="account-links"
      [attr.aria-expanded]="open()"
      (click)="open.set(!open())"
    >
      <app-portrait [small]="true" />
      <span>{{ firstName() }}</span><app-account-icon name="down" />
    </button>
    <div id="account-links" [inert]="!open()">
      <div class="account-info">
        <strong>{{ account.name() }}</strong>
        <div>{{ account.user()?.email }}</div>
      </div>
      <a
        routerLink="/profile"
        routerLinkActive="selected"
        ariaCurrentWhenActive="page"
        (click)="close()"
      >
        <app-account-icon name="profile" /> <ng-container i18n>Profile</ng-container>
      </a>
      <a
        routerLink="/settings"
        routerLinkActive="selected"
        ariaCurrentWhenActive="page"
        (click)="close()"
      >
        <app-account-icon name="settings" /> <ng-container i18n>Settings</ng-container>
      </a>
      <ng-content />
    </div>
  `,
})
export class AccountMenu {
  readonly active = input.required<boolean>();
  protected readonly account = inject(AccountPreferences);
  protected readonly firstName = computed(() => this.account.name().split(/\s+/)[0]);
  protected readonly open = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');

  protected dismissOutside(event: Event) {
    if (this.open() && !event.composedPath().includes(this.host.nativeElement))
      this.open.set(false);
  }

  protected close() {
    this.open.set(false);
    this.trigger().nativeElement.focus();
  }

  protected accountMenuForLabel(name: string) {
    return $localize`Account menu for ${name}:name:`;
  }
}
