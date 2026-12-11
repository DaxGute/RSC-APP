/**
 * Public Supabase API key selection.
 * Publishable keys (`sb_publishable_...`) and legacy anon JWTs are both opaque strings.
 * Nothing here decodes the key or requires a JWT shape.
 */

export type SupabasePublicKeySource = 'publishable' | 'anon' | 'missing';

export type SupabasePublicKeyEnv = {
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
  EXPO_PUBLIC_SUPABASE_ANON_KEY?: string;
};

export type ResolvedSupabasePublicKey = {
  key: string | undefined;
  source: SupabasePublicKeySource;
  present: boolean;
};

function nonempty(value: string | undefined): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/** Prefer the publishable env var. Fall back to the legacy anon env var. */
export function resolveSupabasePublicKey(env: SupabasePublicKeyEnv): ResolvedSupabasePublicKey {
  const publishable = nonempty(env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  if (publishable) {
    return { key: publishable, source: 'publishable', present: true };
  }

  const anon = nonempty(env.EXPO_PUBLIC_SUPABASE_ANON_KEY);
  if (anon) {
    return { key: anon, source: 'anon', present: true };
  }

  return { key: undefined, source: 'missing', present: false };
}
