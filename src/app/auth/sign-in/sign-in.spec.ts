import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Auth } from '../auth';
import { SignIn } from './sign-in';

describe('SignIn', () => {
  const signIn = vi.fn();
  const navigateByUrl = vi.fn();

  beforeEach(async () => {
    signIn.mockReset().mockResolvedValue(undefined);
    navigateByUrl.mockReset().mockResolvedValue(true);
    await TestBed.configureTestingModule({
      imports: [SignIn],
      providers: [
        { provide: Auth, useValue: { configured: true, signIn } },
        { provide: Router, useValue: { navigateByUrl } },
      ],
    }).compileComponents();
  });

  it('submits typed credentials and opens the overview', async () => {
    const fixture = TestBed.createComponent(SignIn);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const email = element.querySelector<HTMLInputElement>('input[type="email"]')!;
    const password = element.querySelector<HTMLInputElement>('input[type="password"]')!;
    email.value = 'owner@example.test';
    email.dispatchEvent(new Event('input'));
    password.value = 'synthetic-password';
    password.dispatchEvent(new Event('input'));
    element.querySelector('form')?.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(signIn).toHaveBeenCalledWith('owner@example.test', 'synthetic-password');
    expect(navigateByUrl).toHaveBeenCalledWith('/');
  });
});
