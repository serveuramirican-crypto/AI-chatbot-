import crypto from "crypto"
import { getSupabaseAdmin } from "../supabase-server"
import type { ReturnRequestRow, SupportTicketRow } from "../../types/database"

export function maskEmail(email: string): string {
  const [local, domain] = email.trim().split("@")
  if (!local || !domain) return "***"
  const prefix = local.slice(0, 2)
  return `${prefix}***@${domain}`
}

export async function createSupportTicket(params: {
  tenantId: string
  shopDomain: string
  sessionId?: string
  conversationId?: string
  orderId?: string
  orderName?: string
  customerId?: string
  customerEmail?: string
  category?: string
  priority?: "low" | "normal" | "high" | "urgent"
  subject: string
  summary: string
}): Promise<{ ok: boolean; ticket?: SupportTicketRow; error?: string }> {
  const admin = getSupabaseAdmin()
  if (!admin) return { ok: false, error: "Admin DB client unavailable" }

  const ticketNumber = `TKT-${Date.now().toString(36).toUpperCase()}-${crypto
    .randomBytes(2)
    .toString("hex")
    .toUpperCase()}`

  const { data, error } = await admin
    .from("support_tickets")
    .insert({
      ticket_number: ticketNumber,
      tenant_id: params.tenantId,
      shop_domain: params.shopDomain,
      session_id: params.sessionId ?? null,
      conversation_id: params.conversationId ?? null,
      order_id: params.orderId ?? null,
      order_name: params.orderName ?? null,
      customer_id: params.customerId ?? null,
      customer_email_masked: params.customerEmail ? maskEmail(params.customerEmail) : null,
      category: params.category ?? "general",
      priority: params.priority ?? "normal",
      status: "open",
      subject: params.subject,
      summary: params.summary,
    })
    .select("*")
    .single()

  if (error || !data) return { ok: false, error: error?.message || "Failed to create ticket" }
  return { ok: true, ticket: data as SupportTicketRow }
}

export async function createHumanHandoff(params: {
  tenantId: string
  shopDomain: string
  sessionId: string
  conversationId: string
  reason: string
}) {
  const admin = getSupabaseAdmin()
  if (!admin) return { ok: false, error: "Admin DB client unavailable" }

  const handoffId = `HO-${crypto.randomUUID()}`

  const { error } = await admin.from("human_handoffs").insert({
    handoff_id: handoffId,
    tenant_id: params.tenantId,
    shop_domain: params.shopDomain,
    session_id: params.sessionId,
    conversation_id: params.conversationId,
    reason: params.reason,
    status: "pending",
  })

  if (error) return { ok: false, error: error.message }
  return { ok: true, handoffId }
}

export async function createReturnRequest(params: {
  tenantId: string
  shopDomain: string
  sessionId?: string
  conversationId?: string
  orderId: string
  orderName: string
  items: Array<{ lineItemId?: string; title: string; quantity: number }>
  reason: string
}): Promise<{ ok: boolean; request?: ReturnRequestRow; error?: string }> {
  const admin = getSupabaseAdmin()
  if (!admin) return { ok: false, error: "Admin DB client unavailable" }

  const requestNumber = `RET-${Date.now().toString(36).toUpperCase()}-${crypto
    .randomBytes(2)
    .toString("hex")
    .toUpperCase()}`

  const { data, error } = await admin
    .from("return_requests")
    .insert({
      request_number: requestNumber,
      tenant_id: params.tenantId,
      shop_domain: params.shopDomain,
      session_id: params.sessionId ?? null,
      conversation_id: params.conversationId ?? null,
      order_id: params.orderId,
      order_name: params.orderName,
      items: params.items,
      reason: params.reason,
      status: "pending_review",
    })
    .select("*")
    .single()

  if (error || !data) {
    return { ok: false, error: error?.message || "Failed to create return request" }
  }
  return { ok: true, request: data as ReturnRequestRow }
}

export async function queryKnowledgeDocuments(
  tenantId: string,
  query: string,
  limit = 5
) {
  const admin = getSupabaseAdmin()
  if (!admin) return []

  const { data, error } = await admin
    .from("knowledge_documents")
    .select("id, title, doc_type, content, source_url")
    .eq("tenant_id", tenantId)
    .eq("status", "active")
    .ilike("content", `%${query.trim()}%`)
    .limit(limit)

  if (error || !data) return []
  return data
}
