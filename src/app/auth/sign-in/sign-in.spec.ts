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
        {
          provide: Router,
          useValue: {
            navigateByUrl,
            currentNavigation: () => null,
            lastSuccessfulNavigation: () => null,
          },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function enterCredentials(page: HTMLElement): void {
    for (const [name, value] of [
      ['email', 'owner@example.test'],
      ['password', 'synthetic-password'],
    ]) {
      const input = page.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
  }

  it('keeps inline validation hidden on blur until the first submission', async () => {
    const fixture = TestBed.createComponent(SignIn);
    await fixture.whenStable();
    const page: HTMLElement = fixture.nativeElement;
    const email = page.querySelector<HTMLInputElement>('input[name=email]')!;
    const submit = page.querySelector<HTMLButtonElement>('button[type=submit]')!;
    email.value = 'invalid';
    email.dispatchEvent(new Event('input'));
    email.focus();
    submit.focus();
    await fixture.whenStable();
    expect(page.querySelector('#email-error')).toBeNull();
    expect(email.hasAttribute('aria-invalid')).toBe(false);
    submit.click();
    await fixture.whenStable();
    expect(page.querySelector('#email-error')).not.toBeNull();
    expect(email.getAttribute('aria-describedby')).toBe('email-error');
    expect(document.activeElement).toBe(email);
  });

  it('continues signing in when reading the reflection canvas throws', async () => {
    const fixture = TestBed.createComponent(SignIn);
    await fixture.whenStable();
    const page: HTMLElement = fixture.nativeElement;
    const image = page.querySelector<HTMLImageElement>('app-waterline img')!;
    const canvas = page.querySelector<HTMLCanvasElement>('canvas')!;
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    const bounds = vi.spyOn(image, 'getBoundingClientRect').mockReturnValue(new DOMRect());
    const getImageData = vi.fn(() => {
      throw new DOMException('Canvas read blocked', 'SecurityError');
    });
    vi.spyOn(canvas, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
      getImageData,
    } as unknown as CanvasRenderingContext2D);
    image.dispatchEvent(new Event('load'));
    bounds.mockReturnValue(new DOMRect(0, 0, 800, 800));

    enterCredentials(page);
    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await fixture.whenStable();

    expect(getImageData).toHaveBeenCalledOnce();
    expect(canvas.hidden).toBe(true);
    expect(signIn).toHaveBeenCalledOnce();
    expect(navigateByUrl).toHaveBeenCalledWith('/');
    expect(page.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(false);
  });

  it('focuses the authentication error and allows a retry when the submit button loses focus', async () => {
    signIn.mockRejectedValueOnce(new Error('Invalid credentials'));
    const fixture = TestBed.createComponent(SignIn);
    await fixture.whenStable();
    const page: HTMLElement = fixture.nativeElement;
    enterCredentials(page);
    const submit = page.querySelector<HTMLButtonElement>('button[type=submit]')!;
    submit.focus();
    submit.click();
    submit.blur();
    await fixture.whenStable();
    expect(document.activeElement).toBe(page.querySelector('#sign-in-error'));
    expect(submit.disabled).toBe(false);
    expect(navigateByUrl).not.toHaveBeenCalled();
    submit.click();
    await fixture.whenStable();
    expect(signIn).toHaveBeenCalledTimes(2);
    expect(navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('respects focus moved to another field during a failed sign-in', async () => {
    let rejectSignIn!: (error: Error) => void;
    signIn.mockReturnValueOnce(
      new Promise<void>((_, reject) => {
        rejectSignIn = reject;
      }),
    );
    const fixture = TestBed.createComponent(SignIn);
    await fixture.whenStable();
    const page: HTMLElement = fixture.nativeElement;
    enterCredentials(page);
    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    const email = page.querySelector<HTMLInputElement>('input[name=email]')!;
    email.focus();
    rejectSignIn(new Error('Invalid credentials'));
    await fixture.whenStable();
    expect(page.querySelector('#sign-in-error')).not.toBeNull();
    expect(document.activeElement).toBe(email);
  });

  it('focuses the first invalid credential on submit', async () => {
    const fixture = TestBed.createComponent(SignIn);
    await fixture.whenStable();
    const page: HTMLElement = fixture.nativeElement;
    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(page.querySelector('input[type=email]'));
    expect(signIn).not.toHaveBeenCalled();
  });

  it('reveals and hides the password without submitting or losing its value', async () => {
    const fixture = TestBed.createComponent(SignIn);
    await fixture.whenStable();
    const page: HTMLElement = fixture.nativeElement;
    const password = page.querySelector<HTMLInputElement>('input[name=password]')!;
    const toggle = page.querySelector<HTMLButtonElement>('.password-toggle')!;
    password.value = 'synthetic-password';
    password.dispatchEvent(new Event('input'));
    toggle.click();
    await fixture.whenStable();
    expect(password.type).toBe('text');
    expect(toggle.getAttribute('aria-label')).toBe('Hide password');
    toggle.click();
    await fixture.whenStable();
    expect(password.type).toBe('password');
    expect(password.value).toBe('synthetic-password');
    expect(signIn).not.toHaveBeenCalled();
  });

  it('submits typed credentials and opens the overview', async () => {
    const fixture = TestBed.createComponent(SignIn);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const email = element.querySelector<HTMLInputElement>('input[type="email"]')!;
    const password = element.querySelector<HTMLInputElement>('input[type="password"]')!;
    expect(email.autocomplete).toBe('email');
    expect(password.autocomplete).toBe('current-password');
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
