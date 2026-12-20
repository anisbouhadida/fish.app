import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const directory = new URL('../src/environments/', import.meta.url);
const supabaseUrl = process.env.SUPABASE_URL ?? '';
const supabasePublishableKey = process.env.SUPABASE_PUBLISHABLE_KEY ?? '';

if (supabasePublishableKey && !supabasePublishableKey.startsWith('sb_publishable_')) {
  throw new Error('SUPABASE_PUBLISHABLE_KEY must be a Supabase publishable key.');
}

mkdirSync(fileURLToPath(directory), { recursive: true });
writeFileSync(
  new URL('environment.generated.ts', directory),
  `export const environment = ${JSON.stringify({ supabaseUrl, supabasePublishableKey }, null, 2)};\n`,
);
