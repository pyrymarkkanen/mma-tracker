import type { SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

const AUTH_CALLBACK_RE = /(?:^|[?&#])(?:code|access_token|refresh_token|error_description)=|(?:^|[?&#])type=(?:recovery|signup|magiclink|email_change)/i;

/**
 * Lightweight sync check for an existing Supabase session or auth callback URL
 * so signed-out local-only users avoid downloading `@supabase/supabase-js` on boot.
 */
export function hasLikelySupabaseSession(): boolean {
  if (!isSupabaseConfigured || typeof window === 'undefined') {
    return false;
  }
  try {
    if (AUTH_CALLBACK_RE.test(window.location.search) || AUTH_CALLBACK_RE.test(window.location.hash)) {
      return true;
    }
    const ls = window.localStorage;
    for (let i = 0; i < ls.length; i += 1) {
      const key = ls.key(i);
      if (!key) continue;
      if ((key.startsWith('sb-') && key.endsWith('-auth-token')) || key.includes('supabase.auth.token')) {
        const val = ls.getItem(key);
        if (val && val.length > 2) return true;
      }
    }
    return false;
  } catch {
    return true;
  }
}

let cachedClientPromise: Promise<SupabaseClient | null> | null = null;

export function getSupabase(): Promise<SupabaseClient | null> {
  if (!isSupabaseConfigured) {
    return Promise.resolve(null);
  }
  if (!cachedClientPromise) {
    cachedClientPromise = import('@supabase/supabase-js')
      .then(({ createClient }) =>
        createClient(supabaseUrl, supabasePublishableKey, {
          auth: {
            flowType: 'pkce',
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true,
          },
        })
      )
      .catch((err) => {
        cachedClientPromise = null;
        throw err;
      });
  }
  return cachedClientPromise;
}
