import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

type GlobalSupabase = typeof globalThis & { vtmSupabase?: SupabaseClient };
const globalSupabase = globalThis as GlobalSupabase;

export function getSupabaseAdmin() {
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured.');
  }
  if (!globalSupabase.vtmSupabase) {
    globalSupabase.vtmSupabase = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return globalSupabase.vtmSupabase;
}
