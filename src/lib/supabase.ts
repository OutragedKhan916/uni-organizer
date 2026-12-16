import { createClient } from '@supabase/supabase-js'

/** Null when the site was built without Supabase settings; the app then stays local-only. */
export const supabase =
  SUPABASE_URL && SUPABASE_ANON_KEY
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        // PKCE puts the sign-in code in the query string, so it cannot clash with the hash router.
        auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      })
    : null
