import { DatePipe } from '@angular/common';
import { Component, inject, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import type { Edit } from './account-editor';
import { AccountPreferences } from './account-preferences';
import { Portrait } from './portrait';
import { AccountIcon } from './account-icon';

@Component({
  selector: 'app-profile',
  imports: [DatePipe, MatButtonModule, Portrait, AccountIcon],
  templateUrl: './profile.html',
  styleUrl: './profile.scss',
})
export class Profile {
  readonly edit = output<Edit>();
  protected readonly account = inject(AccountPreferences);
}
