import { z } from "zod"

// ── Shared Identifiers & Money Helpers ───────────────────────────────────────

export type ActorType =
  | "customer"
  | "ai_agent"
  | "human_agent"
  | "shopify_webhook"
  | "system"

export type AttributionCategory = "direct_ai" | "ai_assisted" | "organic"

/**
 * Normalizes a monetary value into a fixed 2-decimal string (e.g. "29.90")
 * for decimal-safe PostgreSQL NUMERIC(12, 2) storage.
 */
export function toDecimalMoney(value: number | string): string {
  const num = typeof value === "number" ? value : Number(String(value).trim())
  if (!Number.isFinite(num) || num < 0) {
    throw new Error(`Invalid monetary amount: ${value}`)
  }
  return num.toFixed(2)
}

export function toDecimalCost(value: number | string): string {
  const num = typeof value === "number" ? value : Number(String(value).trim())
  if (!Number.isFinite(num) || num < 0) {
    throw new Error(`Invalid cost amount: ${value}`)
  }
  return num.toFixed(6)
}

// ── Core Models ──────────────────────────────────────────────────────────────

export interface TenantRow {
  id: string
  shop_domain: string
  name: string | null
  plan: string
  status: "active" | "suspended" | "uninstalled"
  created_at: string
  updated_at: string
}

export interface ShopInstallationRow {
  id: string
  tenant_id: string
  shop_domain: string
  app_version: string | null
  scopes: string[]
  theme_id: string | null
  install_status: "installed" | "uninstalled" | "pending"
  installed_at: string
  uninstalled_at: string | null
  updated_at: string
}

export interface VisitorRow {
  id: string
  visitor_id: string
  tenant_id: string
  shop_domain: string
  first_seen_at: string
  last_seen_at: string
  locale: string | null
  user_agent_hash: string | null
}

export interface SessionRow {
  id: string
  session_id: string
  tenant_id: string
  shop_domain: string
  visitor_id: string
  customer_id: string | null
  started_at: string
  last_activity_at: string
  expires_at: string | null
  metadata: Record<string, unknown>
}

export interface ConversationRow {
  id: string
  conversation_id: string
  tenant_id: string
  shop_domain: string
  session_id: string
  visitor_id: string | null
  workflow_id: string | null
  agent_id: string | null
  status: "active" | "escalated" | "resolved" | "closed"
  is_taken_over: boolean
  created_at: string
  updated_at: string
}

export interface MessageRow {
  id: string
  message_id: string
  tenant_id: string
  shop_domain: string
  conversation_id: string
  session_id: string
  role: "user" | "assistant" | "system" | "tool" | "admin"
  content: string
  metadata: Record<string, unknown>
  created_at: string
}

export interface AgentRunRow {
  id: string
  agent_run_id: string
  tenant_id: string
  shop_domain: string
  session_id: string
  conversation_id: string
  message_id: string | null
  agent_id: string | null
  model_id: string | null
  status: "running" | "completed" | "failed" | "timeout"
  latency_ms: number | null
  prompt_tokens: number
  completion_tokens: number
  total_tokens: number
  error_message: string | null
  started_at: string
  completed_at: string | null
}

export interface ToolCallRow {
  id: string
  tool_call_id: string
  agent_run_id: string
  tenant_id: string
  shop_domain: string
  session_id: string
  conversation_id: string
  tool_name: string
  arguments_sanitized: Record<string, unknown>
  result_summary: Record<string, unknown>
  success: boolean
  latency_ms: number | null
  error_message: string | null
  created_at: string
}

// ── Ecommerce Models ─────────────────────────────────────────────────────────

export interface CartRow {
  id: string
  cart_id: string
  tenant_id: string
  shop_domain: string
  session_id: string | null
  visitor_id: string | null
  attribution_id: string | null
  currency_code: string
  subtotal_amount: string
  item_count: number
  status: "active" | "checkout_started" | "converted" | "abandoned"
  created_at: string
  updated_at: string
}

export interface OrderAttributionRow {
  id: string
  attribution_id: string
  tenant_id: string
  shop_domain: string
  order_id: string
  order_name: string | null
  visitor_id: string | null
  session_id: string | null
  conversation_id: string | null
  message_id: string | null
  agent_run_id: string | null
  tool_call_id: string | null
  cart_id: string | null
  checkout_id: string | null
  attribution_category: AttributionCategory
  currency_code: string
  attributed_amount: string
  created_at: string
}

// ── Analytics Event Schema & PII Guard ─────────────────────────────────────

const FORBIDDEN_PII_KEYS = new Set([
  "email",
  "customer_email",
  "phone",
  "telephone",
  "address",
  "shipping_address",
  "billing_address",
  "first_name",
  "last_name",
  "full_name",
  "card_number",
  "cvv",
  "password",
  "access_token",
])

export function sanitizeAnalyticsPayload(
  payload: Record<string, unknown> | undefined
): Record<string, unknown> {
  if (!payload || typeof payload !== "object") return {}
  const cleaned: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(payload)) {
    const lower = k.toLowerCase()
    if (FORBIDDEN_PII_KEYS.has(lower)) continue
    if (v && typeof v === "object" && !Array.isArray(v)) {
      cleaned[k] = sanitizeAnalyticsPayload(v as Record<string, unknown>)
    } else {
      cleaned[k] = v
    }
  }
  return cleaned
}

export const AnalyticsEventInputSchema = z.object({
  event_id: z.string().min(4).max(128).optional(),
  event_name: z.string().min(2).max(120),
  tenant_id: z.string().uuid(),
  shop_domain: z.string().min(3).max(255),
  visitor_id: z.string().max(128).optional().nullable(),
  session_id: z.string().max(128).optional().nullable(),
  conversation_id: z.string().max(128).optional().nullable(),
  message_id: z.string().max(128).optional().nullable(),
  agent_run_id: z.string().max(128).optional().nullable(),
  tool_call_id: z.string().max(128).optional().nullable(),
  cart_id: z.string().max(128).optional().nullable(),
  checkout_id: z.string().max(128).optional().nullable(),
  order_id: z.string().max(128).optional().nullable(),
  attribution_id: z.string().max(128).optional().nullable(),
  actor_type: z
    .enum(["customer", "ai_agent", "human_agent", "shopify_webhook", "system"])
    .default("system"),
  event_timestamp: z.string().datetime().optional(),
  event_payload: z.record(z.string(), z.unknown()).optional(),
  idempotency_key: z.string().min(4).max(255),
})

export type AnalyticsEventInput = z.infer<typeof AnalyticsEventInputSchema>

// ── Support Models ───────────────────────────────────────────────────────────

export interface SupportTicketRow {
  id: string
  ticket_number: string
  tenant_id: string
  shop_domain: string
  session_id: string | null
  conversation_id: string | null
  order_id: string | null
  order_name: string | null
  customer_id: string | null
  customer_email_masked: string | null
  category: string
  priority: "low" | "normal" | "high" | "urgent"
  status: "open" | "in_progress" | "waiting_customer" | "resolved" | "closed"
  subject: string
  summary: string
  created_at: string
  updated_at: string
}

export interface ReturnRequestRow {
  id: string
  request_number: string
  tenant_id: string
  shop_domain: string
  session_id: string | null
  conversation_id: string | null
  order_id: string
  order_name: string
  items: Array<{ lineItemId?: string; title: string; quantity: number }>
  reason: string
  status: "pending_review" | "approved" | "rejected" | "completed"
  reviewed_by: string | null
  review_notes: string | null
  created_at: string
  updated_at: string
}
