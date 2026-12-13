-- ============================================================================
-- Phase 3 Migration B: Analytics (Append-Only) & Support Models
-- ============================================================================

-- ── ANALYTICS ENTITIES (NO RAW PII IN PAYLOADS) ─────────────────────────────

CREATE TABLE IF NOT EXISTS public.analytics_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id TEXT NOT NULL UNIQUE,
  event_name TEXT NOT NULL,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL,
  visitor_id TEXT,
  session_id TEXT,
  conversation_id TEXT,
  message_id TEXT,
  agent_run_id TEXT,
  tool_call_id TEXT,
  cart_id TEXT,
  checkout_id TEXT,
  order_id TEXT,
  attribution_id TEXT,
  actor_type TEXT NOT NULL DEFAULT 'system'
    CHECK (actor_type IN ('customer', 'ai_agent', 'human_agent', 'shopify_webhook', 'system')),
  event_timestamp TIMESTAMPTZ NOT NULL DEFAULT now(),
  event_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_analytics_events_tenant_time
  ON public.analytics_events(tenant_id, event_timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_name
  ON public.analytics_events(tenant_id, event_name, event_timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_session
  ON public.analytics_events(tenant_id, session_id);

-- Enforce append-only semantics on analytics_events
CREATE OR REPLACE FUNCTION public.prevent_analytics_events_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'analytics_events is append-only and cannot be updated or deleted';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_analytics_events_append_only ON public.analytics_events;
CREATE TRIGGER trg_analytics_events_append_only
  BEFORE UPDATE OR DELETE ON public.analytics_events
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_analytics_events_mutation();

CREATE TABLE IF NOT EXISTS public.product_impressions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id TEXT NOT NULL UNIQUE,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL,
  session_id TEXT,
  conversation_id TEXT,
  message_id TEXT,
  agent_run_id TEXT,
  tool_call_id TEXT,
  shopify_product_id TEXT NOT NULL,
  shopify_variant_id TEXT,
  position_index INTEGER,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_product_impressions_tenant
  ON public.product_impressions(tenant_id, shopify_product_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.product_clicks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id TEXT NOT NULL UNIQUE,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL,
  session_id TEXT,
  conversation_id TEXT,
  message_id TEXT,
  shopify_product_id TEXT NOT NULL,
  shopify_variant_id TEXT,
  click_target TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_product_clicks_tenant
  ON public.product_clicks(tenant_id, shopify_product_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.cart_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id TEXT NOT NULL UNIQUE,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL,
  session_id TEXT,
  conversation_id TEXT,
  message_id TEXT,
  agent_run_id TEXT,
  tool_call_id TEXT,
  cart_id TEXT,
  action TEXT NOT NULL CHECK (action IN ('cart:get', 'cart:add', 'cart:update', 'cart:remove', 'cart:clear')),
  shopify_variant_id TEXT,
  quantity INTEGER,
  verified_cart_total NUMERIC(12, 2),
  currency_code TEXT DEFAULT 'USD',
  confirmed_by_customer BOOLEAN NOT NULL DEFAULT true,
  success BOOLEAN NOT NULL DEFAULT true,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_cart_events_tenant
  ON public.cart_events(tenant_id, action, created_at DESC);

CREATE TABLE IF NOT EXISTS public.checkout_assistance_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id TEXT NOT NULL UNIQUE,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL,
  session_id TEXT,
  conversation_id TEXT,
  cart_id TEXT,
  checkout_id TEXT,
  attribution_id TEXT,
  stage TEXT NOT NULL CHECK (stage IN ('redirect_proposed', 'redirect_confirmed', 'checkout_opened', 'checkout_completed')),
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_checkout_assistance_tenant
  ON public.checkout_assistance_events(tenant_id, stage, created_at DESC);

CREATE TABLE IF NOT EXISTS public.support_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id TEXT NOT NULL UNIQUE,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL,
  session_id TEXT,
  conversation_id TEXT,
  agent_run_id TEXT,
  tool_call_id TEXT,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'order_lookup_success', 'order_lookup_denied', 'order_lookup_rate_limited',
    'faq_answered', 'return_requested', 'ticket_created', 'human_escalated'
  )),
  resolved_by_ai BOOLEAN NOT NULL DEFAULT false,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_support_events_tenant
  ON public.support_events(tenant_id, event_type, created_at DESC);

CREATE TABLE IF NOT EXISTS public.customer_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id TEXT NOT NULL UNIQUE,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL,
  session_id TEXT,
  conversation_id TEXT,
  message_id TEXT,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  sentiment TEXT CHECK (sentiment IN ('positive', 'neutral', 'negative')),
  comment_sanitized TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_customer_feedback_tenant
  ON public.customer_feedback(tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.usage_costs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL,
  agent_run_id TEXT REFERENCES public.agent_runs(agent_run_id) ON DELETE SET NULL,
  session_id TEXT,
  conversation_id TEXT,
  provider TEXT NOT NULL,
  model_id TEXT NOT NULL,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  total_tokens INTEGER NOT NULL DEFAULT 0,
  cost_usd NUMERIC(12, 6) NOT NULL DEFAULT 0.000000,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_usage_costs_tenant
  ON public.usage_costs(tenant_id, created_at DESC);

-- ── SUPPORT ENTITIES ────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number TEXT NOT NULL UNIQUE,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL,
  session_id TEXT,
  conversation_id TEXT,
  order_id TEXT,
  order_name TEXT,
  customer_id TEXT,
  customer_email_masked TEXT,
  category TEXT NOT NULL DEFAULT 'general',
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'waiting_customer', 'resolved', 'closed')),
  subject TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_support_tickets_tenant_status
  ON public.support_tickets(tenant_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.human_handoffs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  handoff_id TEXT NOT NULL UNIQUE,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL,
  session_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  assigned_to TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'resolved')),
  escalated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_human_handoffs_tenant
  ON public.human_handoffs(tenant_id, status, escalated_at DESC);

CREATE TABLE IF NOT EXISTS public.return_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_number TEXT NOT NULL UNIQUE,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL,
  session_id TEXT,
  conversation_id TEXT,
  order_id TEXT NOT NULL,
  order_name TEXT NOT NULL,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_review'
    CHECK (status IN ('pending_review', 'approved', 'rejected', 'completed')),
  reviewed_by TEXT,
  review_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_return_requests_tenant_status
  ON public.return_requests(tenant_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.knowledge_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL,
  title TEXT NOT NULL,
  doc_type TEXT NOT NULL DEFAULT 'faq' CHECK (doc_type IN ('faq', 'policy', 'shipping', 'returns', 'product_guide', 'other')),
  content TEXT NOT NULL,
  source_url TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_knowledge_documents_tenant
  ON public.knowledge_documents(tenant_id, doc_type, status);

-- Enable RLS on all Analytics & Support tables
ALTER TABLE public.analytics_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_impressions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_clicks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checkout_assistance_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usage_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.human_handoffs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.return_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_documents ENABLE ROW LEVEL SECURITY;
