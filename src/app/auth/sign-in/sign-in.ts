import { afterNextRender, Component, ElementRef, inject, Injector, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router } from '@angular/router';
import { Auth } from '../auth';

import { Brand } from '../../shared/brand';
import { PageHeading } from '../../shared/page-heading';

@Component({
  imports: [
    Brand,
    PageHeading,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  selector: 'app-sign-in',
  styleUrl: './sign-in.scss',
  templateUrl: './sign-in.html',
})
export class SignIn {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly auth = inject(Auth);
  protected readonly form = this.formBuilder.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });
  protected readonly submitting = signal(false);
  protected readonly error = signal('');

  protected async submit(): Promise<void> {
    if (this.form.invalid || this.submitting() || !this.auth.configured) {
      this.form.markAllAsTouched();
      if (this.form.invalid) {
        afterNextRender(
          () =>
            this.host.nativeElement.querySelector<HTMLInputElement>('input.ng-invalid')?.focus(),
          { injector: this.injector },
        );
      }
      return;
    }
    this.submitting.set(true);
    this.error.set('');
    const { email, password } = this.form.getRawValue();
    try {
      await this.auth.signIn(email.trim(), password);
      await this.router.navigateByUrl('/');
    } catch {
      this.error.set('Could not sign in. Check your email, password, and connection.');
    } finally {
      this.submitting.set(false);
    }
  }
}
