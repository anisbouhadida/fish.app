import { Service } from '@angular/core';
import { createClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment.generated';
import type { Database } from './database.types';

@Service()
export class SupabaseClient {
  readonly client =
    environment.supabaseUrl && environment.supabasePublishableKey
      ? createClient<Database>(environment.supabaseUrl, environment.supabasePublishableKey)
      : null;
}
