import { Component, effect, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router } from '@angular/router';
import { Auth } from '../../auth/auth';

@Component({
  imports: [MatButtonModule],
  selector: 'app-overview',
  templateUrl: './overview.html',
})
export class Overview {
  protected readonly auth = inject(Auth);
  private readonly router = inject(Router);
  protected readonly signingOut = signal(false);
  protected readonly error = signal('');

  constructor() {
    effect(() => {
      if (!this.auth.session()) {
        void this.router.navigateByUrl('/sign-in');
      }
    });
  }

  protected async signOut(): Promise<void> {
    if (this.signingOut()) {
      return;
    }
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
