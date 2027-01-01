// Verify the static directory before serving it or handing it to Wrangler.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const directory = 'dist/fish-app/browser';
const url = process.env.SUPABASE_URL ?? '';
const key = process.env.SUPABASE_PUBLISHABLE_KEY ?? '';
const origin = url ? new URL(url).origin : '';
if (url)
  assert(
    url === origin || url === origin + '/',
    'Use a project origin without paths or credentials.',
  );
const hosted = process.argv.includes('--hosted');
if (hosted) {
  const ref = readFileSync('supabase/.temp/project-ref', 'utf8').trim();
  assert(origin === 'https://' + ref + '.supabase.co', 'Expected the linked hosted project.');
  assert(/^sb_publishable_[-\w]+$/.test(key), 'Expected a publishable key.');
}
let foundUrl = false,
  foundKey = false;
const artwork = new Set(['fish.svg', 'waterline.jpg', 'silk-still.webp', 'silk-dive.webp']);
for (const portrait of ['ink', 'pearl']) {
  for (const size of [112, 768]) artwork.add(`portrait-${portrait}-${size}.webp`);
}
for (const name of artwork) {
  assert.deepEqual(
    readFileSync(join(directory, name)),
    readFileSync(join('public', name)),
    'Unexpected content for ' + name,
  );
}
for (const file of readdirSync(directory, { withFileTypes: true })) {
  assert(
    file.isFile() &&
      (artwork.has(file.name) || /^(index\.html|_headers|[\w-]+\.(js|css))$/.test(file.name)),
    'Unexpected deployment asset.',
  );
  if (file.name === '_headers' || (artwork.has(file.name) && file.name !== 'fish.svg')) continue;
  const body = readFileSync(join(directory, file.name), 'utf8');
  assert(
    !/sb_secret_[\w-]+|postgres(?:ql)?:\/\/|-----BEGIN [\w ]*PRIVATE KEY-----|eyJ[\w-]+\.[\w-]+\.[\w-]+/.test(
      body,
    ),
    'Possible credential in ' + file.name,
  );
  if (hosted)
    assert(
      !body.includes('127.0.0.1:54321') && !body.includes('localhost:54321'),
      'Local Supabase URL in hosted build.',
    );
  if (file.name.endsWith('.js')) {
    foundUrl ||= body.includes(url);
    foundKey ||= body.includes(key);
  }
}
assert(foundUrl && foundKey, 'Bundle differs from the selected public configuration.');
const html = readFileSync(join(directory, 'index.html'), 'utf8');
const hashes = Array.from(
  html.matchAll(/<script>([\s\S]*?)<\/script>/g),
  (match) => "'sha256-" + createHash('sha256').update(match[1]).digest('base64') + "'",
);
const policy = [
  "default-src 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "script-src 'self' " + hashes.join(' '),
  "connect-src 'self' " + origin,
].join('; ');
writeFileSync(
  join(directory, '_headers'),
  [
    '/*',
    '  Content-Security-Policy: ' + policy,
    '  Referrer-Policy: no-referrer',
    '  X-Content-Type-Options: nosniff',
    '  X-Frame-Options: DENY',
    '  Strict-Transport-Security: max-age=31536000',
    '  Permissions-Policy: camera=(), microphone=(), geolocation=()',
    '',
  ].join('\n'),
);
console.log(
  'Verified static files and generated Worker headers for ' +
    (hosted ? 'hosted' : 'configured') +
    ' build.',
);
