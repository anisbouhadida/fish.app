import {
  afterNextRender,
  Component,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { Router } from '@angular/router';
import { Auth } from '../auth';

import { Brand } from '../../shared/brand';
import { PageHeading } from '../../shared/page-heading';
import { Waterline } from './waterline';

@Component({
  imports: [Brand, PageHeading, ReactiveFormsModule, MatButtonModule, Waterline],
  selector: 'app-sign-in',
  styleUrl: './sign-in.scss',
  templateUrl: './sign-in.html',
})
export class SignIn {
  protected readonly text = {
    hidePassword: $localize`Hide password`,
    showPassword: $localize`Show password`,
    hide: $localize`Hide`,
    show: $localize`Show`,
    signingIn: $localize`Signing in…`,
    signIn: $localize`Sign in`,
  };

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly formBuilder = inject(NonNullableFormBuilder);
  private readonly waterline = viewChild(Waterline);
  protected readonly auth = inject(Auth);
  protected readonly form = this.formBuilder.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });
  protected readonly submitting = signal(false);
  protected readonly passwordVisible = signal(false);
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
    this.waterline()?.ripple();
    const { email, password } = this.form.getRawValue();
    try {
      await this.auth.signIn(email.trim(), password);
      await this.router.navigateByUrl('/');
    } catch {
      this.error.set($localize`Could not sign in. Check your email, password, and connection.`);
      afterNextRender(
        () => {
          if (document.activeElement === document.body) {
            this.host.nativeElement.querySelector<HTMLElement>('#sign-in-error')?.focus();
          }
        },
        { injector: this.injector },
      );
    } finally {
      this.submitting.set(false);
    }
  }
}
