import { sanitizeShopDomain } from "../shopify"
import { getSupabaseAdmin } from "../supabase-server"
import type { TenantRow } from "../../types/database"

export async function resolveOrCreateTenant(
  shopDomain: string,
  name?: string
): Promise<TenantRow | null> {
  const cleanShop = sanitizeShopDomain(shopDomain)
  const admin = getSupabaseAdmin()
  if (!cleanShop || !admin) return null

  const { data, error } = await admin
    .from("tenants")
    .upsert(
      {
        shop_domain: cleanShop,
        ...(name ? { name } : {}),
        status: "active",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "shop_domain" }
    )
    .select("*")
    .single()

  if (error || !data) return null
  return data as TenantRow
}

export async function upsertShopInstallation(params: {
  tenantId: string
  shopDomain: string
  scopes: string[]
  themeId?: string
  appVersion?: string
  installStatus?: "installed" | "uninstalled" | "pending"
}) {
  const admin = getSupabaseAdmin()
  if (!admin) return { ok: false, error: "Admin DB client unavailable" }

  const { error } = await admin.from("shop_installations").upsert(
    {
      tenant_id: params.tenantId,
      shop_domain: params.shopDomain,
      scopes: params.scopes,
      theme_id: params.themeId ?? null,
      app_version: params.appVersion ?? null,
      install_status: params.installStatus ?? "installed",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "shop_domain" }
  )

  return error ? { ok: false, error: error.message } : { ok: true }
}

export async function upsertVisitorAndSession(params: {
  tenantId: string
  shopDomain: string
  visitorId: string
  sessionId: string
  locale?: string
  customerId?: string
}) {
  const admin = getSupabaseAdmin()
  if (!admin) return { ok: false, error: "Admin DB client unavailable" }

  const now = new Date().toISOString()

  await admin.from("visitors").upsert(
    {
      visitor_id: params.visitorId,
      tenant_id: params.tenantId,
      shop_domain: params.shopDomain,
      locale: params.locale ?? null,
      last_seen_at: now,
    },
    { onConflict: "tenant_id,visitor_id" }
  )

  const { error } = await admin.from("sessions").upsert(
    {
      session_id: params.sessionId,
      tenant_id: params.tenantId,
      shop_domain: params.shopDomain,
      visitor_id: params.visitorId,
      customer_id: params.customerId ?? null,
      last_activity_at: now,
    },
    { onConflict: "tenant_id,session_id" }
  )

  return error ? { ok: false, error: error.message } : { ok: true }
}

export async function upsertConversation(params: {
  tenantId: string
  shopDomain: string
  conversationId: string
  sessionId: string
  visitorId?: string
  workflowId?: string
  agentId?: string
  status?: "active" | "escalated" | "resolved" | "closed"
  isTakenOver?: boolean
}) {
  const admin = getSupabaseAdmin()
  if (!admin) return { ok: false, error: "Admin DB client unavailable" }

  const { error } = await admin.from("conversations").upsert(
    {
      conversation_id: params.conversationId,
      tenant_id: params.tenantId,
      shop_domain: params.shopDomain,
      session_id: params.sessionId,
      visitor_id: params.visitorId ?? null,
      workflow_id: params.workflowId ?? null,
      agent_id: params.agentId ?? null,
      status: params.status ?? "active",
      is_taken_over: params.isTakenOver ?? false,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "tenant_id,conversation_id" }
  )

  return error ? { ok: false, error: error.message } : { ok: true }
}

export async function insertMessage(params: {
  tenantId: string
  shopDomain: string
  messageId: string
  conversationId: string
  sessionId: string
  role: "user" | "assistant" | "system" | "tool" | "admin"
  content: string
  metadata?: Record<string, unknown>
}) {
  const admin = getSupabaseAdmin()
  if (!admin) return { ok: false, error: "Admin DB client unavailable" }

  const { error } = await admin.from("messages").upsert(
    {
      message_id: params.messageId,
      tenant_id: params.tenantId,
      shop_domain: params.shopDomain,
      conversation_id: params.conversationId,
      session_id: params.sessionId,
      role: params.role,
      content: params.content,
      metadata: params.metadata ?? {},
    },
    { onConflict: "tenant_id,message_id" }
  )

  return error ? { ok: false, error: error.message } : { ok: true }
}

export async function startAgentRun(params: {
  agentRunId: string
  tenantId: string
  shopDomain: string
  sessionId: string
  conversationId: string
  messageId?: string
  agentId?: string
  modelId?: string
}) {
  const admin = getSupabaseAdmin()
  if (!admin) return { ok: false, error: "Admin DB client unavailable" }

  const { error } = await admin.from("agent_runs").insert({
    agent_run_id: params.agentRunId,
    tenant_id: params.tenantId,
    shop_domain: params.shopDomain,
    session_id: params.sessionId,
    conversation_id: params.conversationId,
    message_id: params.messageId ?? null,
    agent_id: params.agentId ?? null,
    model_id: params.modelId ?? null,
    status: "running",
  })

  return error ? { ok: false, error: error.message } : { ok: true }
}

export async function completeAgentRun(params: {
  agentRunId: string
  tenantId: string
  status: "completed" | "failed" | "timeout"
  latencyMs: number
  promptTokens?: number
  completionTokens?: number
  totalTokens?: number
  errorMessage?: string
}) {
  const admin = getSupabaseAdmin()
  if (!admin) return { ok: false, error: "Admin DB client unavailable" }

  const { error } = await admin
    .from("agent_runs")
    .update({
      status: params.status,
      latency_ms: params.latencyMs,
      prompt_tokens: params.promptTokens ?? 0,
      completion_tokens: params.completionTokens ?? 0,
      total_tokens: params.totalTokens ?? 0,
      error_message: params.errorMessage ?? null,
      completed_at: new Date().toISOString(),
    })
    .eq("agent_run_id", params.agentRunId)
    .eq("tenant_id", params.tenantId)

  return error ? { ok: false, error: error.message } : { ok: true }
}

export async function recordToolCall(params: {
  toolCallId: string
  agentRunId: string
  tenantId: string
  shopDomain: string
  sessionId: string
  conversationId: string
  toolName: string
  argumentsSanitized?: Record<string, unknown>
  resultSummary?: Record<string, unknown>
  success: boolean
  latencyMs?: number
  errorMessage?: string
}) {
  const admin = getSupabaseAdmin()
  if (!admin) return { ok: false, error: "Admin DB client unavailable" }

  const { error } = await admin.from("tool_calls").insert({
    tool_call_id: params.toolCallId,
    agent_run_id: params.agentRunId,
    tenant_id: params.tenantId,
    shop_domain: params.shopDomain,
    session_id: params.sessionId,
    conversation_id: params.conversationId,
    tool_name: params.toolName,
    arguments_sanitized: params.argumentsSanitized ?? {},
    result_summary: params.resultSummary ?? {},
    success: params.success,
    latency_ms: params.latencyMs ?? null,
    error_message: params.errorMessage ?? null,
  })

  return error ? { ok: false, error: error.message } : { ok: true }
}
