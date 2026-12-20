import { TestBed } from '@angular/core/testing';
import { SupabaseClient } from '../shared/supabase-client';
import { Auth } from './auth';

it('clears an expired session if refresh events stop', () => {
  vi.useFakeTimers();
  try {
    const auth = {
      onAuthStateChange: (notify: (event: string, session: object) => void) => {
        notify('INITIAL_SESSION', {
          user: { id: 'a' },
          expires_at: Math.floor(Date.now() / 1000) + 60,
        });
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
    };
    TestBed.configureTestingModule({
      providers: [{ provide: SupabaseClient, useValue: { client: { auth } } }],
    });
    const service = TestBed.inject(Auth);
    expect(service.session()).toBeTruthy();
    vi.advanceTimersByTime(61000);
    expect(service.session()).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});
