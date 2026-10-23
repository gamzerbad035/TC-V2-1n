import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import config from '../next.config.mjs';

test('production does not publish browser source maps or framework header', async () => {
  assert.equal(config.productionBrowserSourceMaps, false);
  assert.equal(config.poweredByHeader, false);
  const rules = await config.headers();
  const headers = Object.fromEntries(rules.find(r => r.source === '/:path*').headers.map(h => [h.key, h.value]));
  assert.equal(headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(headers['Referrer-Policy'], 'strict-origin-when-cross-origin');
});

test('privileged database entry points reject client component imports', () => {
  for (const file of ['lib/supabase/admin.ts', 'lib/supabase/server.ts']) {
    assert.match(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), /^import "server-only"/);
  }
});

test('application source never declares private credentials as public environment variables', () => {
  function scan(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir);
      if (entry.isDirectory()) scan(path);
      else if (/\.[cm]?[jt]sx?$/.test(entry.name)) {
        const source = readFileSync(path, 'utf8');
        assert.doesNotMatch(source, /NEXT_PUBLIC_[A-Z0-9_]*(?:SECRET|SERVICE_ROLE|PRIVATE_KEY|PASSWORD)/, path.pathname);
      }
    }
  }
  for (const dir of ['app/', 'components/', 'lib/']) scan(new URL('../' + dir, import.meta.url));
});
