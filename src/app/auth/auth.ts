import { DestroyRef, Service, inject, signal } from '@angular/core';
import type { Session } from '@supabase/supabase-js';
import { SupabaseClient } from '../shared/supabase-client';

@Service()
export class Auth {
  private readonly supabase = inject(SupabaseClient).client;
  private readonly destroyRef = inject(DestroyRef);
  private readonly currentSession = signal<Session | null>(null);
  private expiry?: ReturnType<typeof setTimeout>;
  readonly session = this.currentSession.asReadonly();
  readonly configured = this.supabase !== null;

  readonly ready = new Promise<void>((resolve) => {
    if (!this.supabase) {
      resolve();
      return;
    }

    const { data } = this.supabase.auth.onAuthStateChange((event, session) => {
      clearTimeout(this.expiry);
      const expiresIn = session?.expires_at ? session.expires_at * 1000 - Date.now() : null;
      this.currentSession.set(expiresIn !== null && expiresIn <= 0 ? null : session);
      if (expiresIn !== null && expiresIn > 0) {
        this.expiry = setTimeout(() => this.currentSession.set(null), expiresIn);
      }
      if (event === 'INITIAL_SESSION') {
        resolve();
      }
    });
    this.destroyRef.onDestroy(() => {
      clearTimeout(this.expiry);
      data.subscription.unsubscribe();
    });
  });

  async signIn(email: string, password: string): Promise<void> {
    if (!this.supabase) {
      throw new Error('Supabase is not configured.');
    }
    const { data, error } = await this.supabase.auth.signInWithPassword({ email, password });
    if (error) {
      throw error;
    }
    if (!data.session) {
      throw new Error('Supabase did not return a session.');
    }
    this.currentSession.set(data.session);
  }

  async signOut(): Promise<void> {
    if (!this.supabase) {
      return;
    }
    const { error } = await this.supabase.auth.signOut();
    if (error) {
      throw error;
    }
    this.currentSession.set(null);
  }
}
