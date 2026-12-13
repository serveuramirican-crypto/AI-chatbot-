import { createClient } from '@supabase/supabase-js'
import { getSanitizedSupabaseUrl, getSanitizedSupabaseAnonKey } from './supabase'

const supabaseUrl = getSanitizedSupabaseUrl()
const supabaseAnonKey = getSanitizedSupabaseAnonKey()

/**
 * Server-side Supabase client for use inside Next.js API routes (/api/**).
 * Intentionally uses the anon key — all access is gated by RLS policies
 * on the agents and workflows tables.
 */
export const supabaseServer = createClient(
  supabaseUrl,
  supabaseAnonKey,
  { auth: { persistSession: false } }
)

/**
 * READ-ONLY client for product catalog tool calls.
 * Falls back to the anon key if no separate readonly key is configured.
 */
export const supabaseReadOnly = createClient(
  supabaseUrl,
  process.env.SUPABASE_READONLY_KEY || supabaseAnonKey,
  { auth: { persistSession: false } }
)

/**
 * Server-only privileged client for multi-tenant core tables
 * (tenants, shopify_connections, webhook_events) protected by RLS.
 * Returns null when SUPABASE_SERVICE_ROLE_KEY is not configured.
 */
export function getSupabaseAdmin() {
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  if (!serviceRoleKey) return null
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  })
}
