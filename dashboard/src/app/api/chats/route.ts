import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin, supabaseServer } from '@/lib/supabase-server'

function getDb() {
  return getSupabaseAdmin() || supabaseServer
}

interface UnifiedMessage {
  id: string
  session_id: string
  role: 'user' | 'agent' | 'admin' | 'assistant'
  content: string
  products?: any
  metadata?: Record<string, any>
  feedback?: { rating?: 'good' | 'bad'; note?: string } | null
  created_at: string
}

interface UnifiedSession {
  id: string
  source: 'chat_sessions' | 'conversations'
  user_name: string
  visitor_id?: string | null
  shop_domain?: string | null
  is_taken_over: boolean
  status: 'active' | 'escalated' | 'resolved' | 'closed'
  tags: string[]
  notes?: string | null
  metadata?: Record<string, any>
  last_interaction: string
  created_at: string
  chat_messages: UnifiedMessage[]
}

function inferTagsFromMessages(messages: UnifiedMessage[]): string[] {
  const combined = messages.map((m) => m.content || '').join(' ').toLowerCase()
  const tags: string[] = []
  if (/order support|suivre ma commande|track order|commande|order/.test(combined)) {
    tags.push('Order Support')
  }
  if (/delivery|livraison|shipping|توصيل/.test(combined)) {
    tags.push('Delivery')
  }
  if (/cancel|annul|إلغاء/.test(combined)) {
    tags.push('Cancellation')
  }
  if (/address|adresse|عنوان/.test(combined)) {
    tags.push('Change Address')
  }
  if (/parcourir|vêtements|pantalon|chemise|robe|product|produit|سعر|ثمن/.test(combined)) {
    tags.push('Product Inquiry')
  }
  if (/human|agent|support|مشكلة|problem/.test(combined)) {
    tags.push('Support')
  }
  return Array.from(new Set(tags))
}

/**
 * GET /api/chats
 * Aggregates conversations from both `chat_sessions`/`chat_messages`
 * and `conversations`/`messages` (+ `human_handoffs`) into a unified inbox list.
 */
export async function GET(req: NextRequest) {
  try {
    const db = getDb()
    const { searchParams } = new URL(req.url)
    const search = (searchParams.get('search') || '').trim().toLowerCase()
    const filter = (searchParams.get('filter') || 'all').trim().toLowerCase()

    const unifiedMap = new Map<string, UnifiedSession>()

    // 1. Fetch from chat_sessions + chat_messages
    const { data: legacySessions } = await db
      .from('chat_sessions')
      .select('*')
      .order('last_interaction', { ascending: false })
      .limit(200)

    if (legacySessions && legacySessions.length > 0) {
      const sessionIds = legacySessions.map((s: any) => s.id)
      const { data: legacyMessages } = await db
        .from('chat_messages')
        .select('*')
        .in('session_id', sessionIds)
        .order('created_at', { ascending: true })

      const msgsBySession = new Map<string, UnifiedMessage[]>()
      for (const m of legacyMessages || []) {
        const list = msgsBySession.get(m.session_id) || []
        const rawRole = m.role || (m.user_message ? 'user' : 'agent')
        if (m.user_message || m.ai_response) {
          if (m.user_message) {
            list.push({
              id: `${m.id}-u`,
              session_id: m.session_id,
              role: 'user',
              content: m.user_message,
              created_at: m.created_at,
            })
          }
          if (m.ai_response) {
            list.push({
              id: `${m.id}-a`,
              session_id: m.session_id,
              role: 'agent',
              content: m.ai_response,
              products: m.products,
              feedback: m.feedback ?? null,
              created_at: m.created_at,
            })
          }
        } else {
          list.push({
            id: m.id,
            session_id: m.session_id,
            role: rawRole,
            content: m.content || '',
            products: m.products,
            feedback: m.feedback ?? null,
            created_at: m.created_at,
          })
        }
        msgsBySession.set(m.session_id, list)
      }

      for (const s of legacySessions) {
        const msgs = msgsBySession.get(s.id) || []
        const meta = (s.metadata && typeof s.metadata === 'object') ? s.metadata : {}
        const storedTags = Array.isArray(s.tags) && s.tags.length > 0
          ? s.tags
          : Array.isArray(meta.tags)
          ? meta.tags
          : inferTagsFromMessages(msgs)

        unifiedMap.set(s.id, {
          id: s.id,
          source: 'chat_sessions',
          user_name: s.user_name || s.id,
          visitor_id: s.visitor_id || null,
          shop_domain: s.shop_domain || null,
          is_taken_over: Boolean(s.is_taken_over),
          status: s.status || meta.status || (s.is_taken_over ? 'escalated' : 'active'),
          tags: storedTags,
          notes: s.notes ?? meta.notes ?? null,
          metadata: meta,
          last_interaction: s.last_interaction || s.created_at,
          created_at: s.created_at,
          chat_messages: msgs,
        })
      }
    }

    // 2. Fetch from conversations + messages (Voiceflow / analytics pipeline)
    const { data: vfConversations } = await db
      .from('conversations')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(200)

    if (vfConversations && vfConversations.length > 0) {
      const convIds = vfConversations.map((c: any) => c.conversation_id)
      const { data: vfMessages } = await db
        .from('messages')
        .select('*')
        .in('conversation_id', convIds)
        .order('created_at', { ascending: true })

      const msgsByConv = new Map<string, UnifiedMessage[]>()
      for (const m of vfMessages || []) {
        if (m.role === 'system' || m.role === 'tool') continue
        const list = msgsByConv.get(m.conversation_id) || []
        list.push({
          id: m.message_id || m.id,
          session_id: m.conversation_id,
          role: m.role === 'assistant' ? 'agent' : m.role,
          content: m.content || '',
          metadata: m.metadata || {},
          feedback: m.metadata?.feedback ?? null,
          created_at: m.created_at,
        })
        msgsByConv.set(m.conversation_id, list)
      }

      for (const c of vfConversations) {
        const key = c.conversation_id || c.id
        if (unifiedMap.has(key)) continue
        const msgs = msgsByConv.get(key) || []
        const lastMsgTime = msgs.length > 0 ? msgs[msgs.length - 1].created_at : null
        unifiedMap.set(key, {
          id: key,
          source: 'conversations',
          user_name: c.visitor_id || key,
          visitor_id: c.visitor_id || null,
          shop_domain: c.shop_domain || null,
          is_taken_over: Boolean(c.is_taken_over),
          status: c.status || 'active',
          tags: inferTagsFromMessages(msgs),
          notes: null,
          metadata: { workflow_id: c.workflow_id, agent_id: c.agent_id },
          last_interaction: lastMsgTime || c.updated_at || c.created_at,
          created_at: c.created_at,
          chat_messages: msgs,
        })
      }
    }

    let results = Array.from(unifiedMap.values()).sort((a, b) => {
      const tA = new Date(a.last_interaction || a.created_at || 0).getTime()
      const tB = new Date(b.last_interaction || b.created_at || 0).getTime()
      return (isNaN(tB) ? 0 : tB) - (isNaN(tA) ? 0 : tA)
    })

    // Apply filters
    if (filter === 'ai') {
      results = results.filter((c) => !c.is_taken_over && c.status !== 'resolved' && c.status !== 'closed')
    } else if (filter === 'human') {
      results = results.filter((c) => c.is_taken_over)
    } else if (filter === 'escalated') {
      results = results.filter((c) => c.status === 'escalated')
    } else if (filter === 'resolved') {
      results = results.filter((c) => c.status === 'resolved' || c.status === 'closed')
    }

    if (search) {
      results = results.filter((c) => {
        const nameMatch = (c.user_name || '').toLowerCase().includes(search) ||
          (c.id || '').toLowerCase().includes(search) ||
          (c.visitor_id || '').toLowerCase().includes(search)
        const tagMatch = c.tags.some((t) => t.toLowerCase().includes(search))
        const msgMatch = c.chat_messages.some((m) =>
          (m.content || '').toLowerCase().includes(search)
        )
        return nameMatch || tagMatch || msgMatch
      })
    }

    return NextResponse.json({ conversations: results })
  } catch (err: any) {
    console.error('[GET /api/chats] error:', err)
    return NextResponse.json({ error: err?.message || 'Failed to load chats' }, { status: 500 })
  }
}

/**
 * PATCH /api/chats
 * Updates takeover status, conversation status, notes, tags, or message feedback.
 */
export async function PATCH(req: NextRequest) {
  try {
    const db = getDb()
    const body = await req.json()
    const {
      id,
      source = 'chat_sessions',
      is_taken_over,
      status,
      notes,
      tags,
      messageId,
      feedback,
    } = body

    if (!id) {
      return NextResponse.json({ error: 'Conversation id is required' }, { status: 400 })
    }

    // Message-level feedback update
    if (messageId && feedback) {
      if (source === 'conversations') {
        const { data: msg } = await db
          .from('messages')
          .select('metadata')
          .eq('message_id', messageId)
          .maybeSingle()
        const mergedMeta = { ...(msg?.metadata || {}), feedback }
        await db
          .from('messages')
          .update({ metadata: mergedMeta })
          .eq('message_id', messageId)
      } else {
        await db
          .from('chat_messages')
          .update({ feedback })
          .eq('id', messageId)
      }
      return NextResponse.json({ ok: true })
    }

    if (source === 'conversations') {
      const updatePayload: Record<string, any> = { updated_at: new Date().toISOString() }
      if (typeof is_taken_over === 'boolean') updatePayload.is_taken_over = is_taken_over
      if (status) updatePayload.status = status

      const { error } = await db
        .from('conversations')
        .update(updatePayload)
        .eq('conversation_id', id)

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 })
      }
      return NextResponse.json({ ok: true })
    }

    // chat_sessions update (with graceful fallback if optional columns haven't migrated yet)
    const { data: current } = await db
      .from('chat_sessions')
      .select('*')
      .eq('id', id)
      .maybeSingle()

    const currentMeta = (current?.metadata && typeof current.metadata === 'object')
      ? { ...current.metadata }
      : {}
    if (status) currentMeta.status = status
    if (notes !== undefined) currentMeta.notes = notes
    if (Array.isArray(tags)) currentMeta.tags = tags

    const updatePayload: Record<string, any> = {}
    if (typeof is_taken_over === 'boolean') updatePayload.is_taken_over = is_taken_over
    if (status) updatePayload.status = status
    if (notes !== undefined) updatePayload.notes = notes
    if (Array.isArray(tags)) updatePayload.tags = tags
    updatePayload.metadata = currentMeta

    const { error } = await db
      .from('chat_sessions')
      .update(updatePayload)
      .eq('id', id)

    if (error) {
      // Fallback if new columns don't exist in DB yet
      const fallbackPayload: Record<string, any> = {}
      if (typeof is_taken_over === 'boolean') fallbackPayload.is_taken_over = is_taken_over
      const { error: fbErr } = await db
        .from('chat_sessions')
        .update(fallbackPayload)
        .eq('id', id)
      if (fbErr) {
        return NextResponse.json({ error: fbErr.message }, { status: 500 })
      }
    }

    return NextResponse.json({ ok: true })
  } catch (err: any) {
    console.error('[PATCH /api/chats] error:', err)
    return NextResponse.json({ error: err?.message || 'Failed to update chat' }, { status: 500 })
  }
}

/**
 * POST /api/chats
 * Send an admin reply message into either `chat_messages` or `messages`.
 */
export async function POST(req: NextRequest) {
  try {
    const db = getDb()
    const { id, source = 'chat_sessions', content } = await req.json()
    if (!id || !content?.trim()) {
      return NextResponse.json({ error: 'id and content are required' }, { status: 400 })
    }

    const now = new Date().toISOString()

    if (source === 'conversations') {
      const { data: conv } = await db
        .from('conversations')
        .select('tenant_id, shop_domain, session_id, conversation_id')
        .eq('conversation_id', id)
        .maybeSingle()

      if (!conv) {
        return NextResponse.json({ error: 'Conversation not found' }, { status: 404 })
      }

      const msgId = `admin-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      const { data, error } = await db
        .from('messages')
        .insert({
          message_id: msgId,
          tenant_id: conv.tenant_id,
          shop_domain: conv.shop_domain,
          conversation_id: conv.conversation_id,
          session_id: conv.session_id,
          role: 'admin',
          content: content.trim(),
          created_at: now,
        })
        .select('*')
        .single()

      if (error) return NextResponse.json({ error: error.message }, { status: 500 })

      await db
        .from('conversations')
        .update({ updated_at: now })
        .eq('conversation_id', id)

      return NextResponse.json({
        message: {
          id: data.message_id || data.id,
          session_id: id,
          role: 'admin',
          content: data.content,
          created_at: data.created_at,
        },
      })
    }

    const { data, error } = await db
      .from('chat_messages')
      .insert({
        session_id: id,
        role: 'admin',
        content: content.trim(),
      })
      .select('*')
      .single()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })

    await db
      .from('chat_sessions')
      .update({ last_interaction: now })
      .eq('id', id)

    return NextResponse.json({ message: data })
  } catch (err: any) {
    console.error('[POST /api/chats] error:', err)
    return NextResponse.json({ error: err?.message || 'Failed to send message' }, { status: 500 })
  }
}

/**
 * DELETE /api/chats
 * Deletes selected conversations (expects `{ items: Array<{ id: string; source?: string }> }`)
 * or all conversations when `{ deleteAll: true }` is passed.
 */
export async function DELETE(req: NextRequest) {
  try {
    const db = getDb()
    const body = await req.json()

    if (body?.deleteAll === true) {
      await db.from('chat_messages').delete().neq('id', '00000000-0000-0000-0000-000000000000')
      await db.from('chat_sessions').delete().neq('id', '00000000-0000-0000-0000-000000000000')
      await db.from('messages').delete().neq('message_id', '__never__')
      await db.from('conversations').delete().neq('conversation_id', '__never__')
      return NextResponse.json({ ok: true, deletedAll: true })
    }

    const items: Array<{ id: string; source?: string }> = body?.items || []

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'No items provided' }, { status: 400 })
    }

    const legacyIds = items.filter((i) => i.source !== 'conversations').map((i) => i.id)
    const vfIds = items.filter((i) => i.source === 'conversations').map((i) => i.id)

    if (legacyIds.length > 0) {
      await db.from('chat_messages').delete().in('session_id', legacyIds)
      await db.from('chat_sessions').delete().in('id', legacyIds)
    }

    if (vfIds.length > 0) {
      await db.from('messages').delete().in('conversation_id', vfIds)
      await db.from('conversations').delete().in('conversation_id', vfIds)
    }

    return NextResponse.json({ ok: true, deleted: items.length })
  } catch (err: any) {
    console.error('[DELETE /api/chats] error:', err)
    return NextResponse.json({ error: err?.message || 'Failed to delete chats' }, { status: 500 })
  }
}
