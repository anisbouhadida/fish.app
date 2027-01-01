import { Component, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AccountHeading } from './account-heading';
import { Profile } from './profile';
import { Settings } from './settings';
import { AccountEditor, type Edit } from './account-editor';

@Component({
  imports: [AccountHeading, Profile, Settings, AccountEditor],
  host: { '(window:beforeunload)': 'beforeUnload($event)' },
  templateUrl: './account.html',
  styleUrl: './account.scss',
})
export class Account {
  protected readonly view: 'profile' | 'settings' = inject(ActivatedRoute).snapshot.data['view'];
  protected readonly edit = signal<Edit | null>(null);
  protected readonly status = signal('');
  private readonly settings = viewChild(Settings);
  hasPendingEdits() {
    const settings = this.settings();
    return !!settings && (settings.switchingLanguage() || settings.targets().hasPendingEdits());
  }
  canLeave() {
    const settings = this.settings();
    return !settings || (!settings.switchingLanguage() && settings.targets().canLeave());
  }
  canSignOut() {
    return this.canLeave();
  }
  protected beforeUnload(event: BeforeUnloadEvent) {
    if (this.hasPendingEdits()) {
      event.preventDefault();
      event.returnValue = '';
    }
  }
  protected open(edit: Edit) {
    this.status.set('');
    this.edit.set(edit);
  }
  protected finish(message: string) {
    this.edit.set(null);
    this.status.set(message);
  }
}
