import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './database.types.ts'
import { readSupabaseConfig } from './env.ts'

// Read the two settings by name: passing all of import.meta.env would bundle every VITE_ value.
export const supabaseConfig = readSupabaseConfig({
  VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
  VITE_SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY,
})

if (!supabaseConfig.ok) {
  console.error(`Supabase is not configured: ${supabaseConfig.error}`)
}

let client: SupabaseClient<Database> | null = null

// The one Supabase client for the app. It acts as the signed-in user, so every read and write is
// limited by RLS. App renders only the setup-error screen when settings are bad, so pages can call
// this without null checks; if that gate is ever bypassed, this throws instead of failing quietly.
export function getSupabase(): SupabaseClient<Database> {
  if (!supabaseConfig.ok) {
    throw new Error(`Supabase is not configured: ${supabaseConfig.error}`)
  }
  client ??= createClient<Database>(supabaseConfig.url, supabaseConfig.anonKey)
  return client
}
