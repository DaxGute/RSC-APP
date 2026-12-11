import assert from 'node:assert/strict';
import { test } from 'node:test';

import { resolveSupabasePublicKey } from './supabasePublicKey.ts';

const publishable = 'sb_publishable_example_key';
const legacyJwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.payload.signature';

test('prefers the publishable env var over the legacy anon var', () => {
  const resolved = resolveSupabasePublicKey({
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishable,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: legacyJwt,
  });
  assert.equal(resolved.key, publishable);
  assert.equal(resolved.source, 'publishable');
  assert.equal(resolved.present, true);
});

test('falls back to the legacy anon var for existing iOS environments', () => {
  const resolved = resolveSupabasePublicKey({
    EXPO_PUBLIC_SUPABASE_ANON_KEY: legacyJwt,
  });
  assert.equal(resolved.key, legacyJwt);
  assert.equal(resolved.source, 'anon');
});

test('accepts a publishable key stored in the legacy anon var', () => {
  const resolved = resolveSupabasePublicKey({
    EXPO_PUBLIC_SUPABASE_ANON_KEY: publishable,
  });
  assert.equal(resolved.key, publishable);
  assert.equal(resolved.source, 'anon');
});

test('trims whitespace and ignores empty values', () => {
  const resolved = resolveSupabasePublicKey({
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '   ',
    EXPO_PUBLIC_SUPABASE_ANON_KEY: `  ${legacyJwt}  `,
  });
  assert.equal(resolved.key, legacyJwt);
  assert.equal(resolved.source, 'anon');
});

test('reports missing when neither key is set', () => {
  const resolved = resolveSupabasePublicKey({});
  assert.equal(resolved.key, undefined);
  assert.equal(resolved.source, 'missing');
  assert.equal(resolved.present, false);
});
