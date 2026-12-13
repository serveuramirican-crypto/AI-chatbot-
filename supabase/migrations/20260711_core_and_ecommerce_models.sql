-- ============================================================================
-- Phase 3 Migration A: Core & Ecommerce Models (Multi-Tenant, Decimal-Safe)
-- Reuses existing public.tenants and public.products without deleting data.
-- ============================================================================

-- ── CORE ENTITIES ───────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.shop_installations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL UNIQUE,
  app_version TEXT,
  scopes TEXT[] NOT NULL DEFAULT '{}',
  theme_id TEXT,
  install_status TEXT NOT NULL DEFAULT 'installed'
    CHECK (install_status IN ('installed', 'uninstalled', 'pending')),
  installed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  uninstalled_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_shop_installations_tenant ON public.shop_installations(tenant_id);

CREATE TABLE IF NOT EXISTS public.visitors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id TEXT NOT NULL,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  locale TEXT,
  user_agent_hash TEXT,
  UNIQUE (tenant_id, visitor_id)
);
CREATE INDEX IF NOT EXISTS idx_visitors_shop_domain ON public.visitors(shop_domain, last_seen_at DESC);

CREATE TABLE IF NOT EXISTS public.sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id TEXT NOT NULL,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  customer_id TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_activity_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (tenant_id, session_id)
);
CREATE INDEX IF NOT EXISTS idx_sessions_visitor ON public.sessions(tenant_id, visitor_id);
CREATE INDEX IF NOT EXISTS idx_sessions_shop ON public.sessions(shop_domain, started_at DESC);

CREATE TABLE IF NOT EXISTS public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id TEXT NOT NULL,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL,
  session_id TEXT NOT NULL,
  visitor_id TEXT,
  workflow_id TEXT,
  agent_id TEXT,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'escalated', 'resolved', 'closed')),
  is_taken_over BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, conversation_id)
);
CREATE INDEX IF NOT EXISTS idx_conversations_session ON public.conversations(tenant_id, session_id);

CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id TEXT NOT NULL,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system', 'tool', 'admin')),
  content TEXT NOT NULL DEFAULT '',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, message_id)
);
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON public.messages(tenant_id, conversation_id, created_at ASC);

CREATE TABLE IF NOT EXISTS public.agent_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_run_id TEXT NOT NULL UNIQUE,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL,
  session_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  message_id TEXT,
  agent_id TEXT,
  model_id TEXT,
  status TEXT NOT NULL DEFAULT 'running'
    CHECK (status IN ('running', 'completed', 'failed', 'timeout')),
  latency_ms INTEGER,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  total_tokens INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_agent_runs_tenant_time ON public.agent_runs(tenant_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_runs_conversation ON public.agent_runs(tenant_id, conversation_id);

CREATE TABLE IF NOT EXISTS public.tool_calls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tool_call_id TEXT NOT NULL UNIQUE,
  agent_run_id TEXT NOT NULL REFERENCES public.agent_runs(agent_run_id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL,
  session_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  tool_name TEXT NOT NULL,
  arguments_sanitized JSONB NOT NULL DEFAULT '{}'::jsonb,
  result_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  success BOOLEAN NOT NULL DEFAULT true,
  latency_ms INTEGER,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_tool_calls_run ON public.tool_calls(agent_run_id);
CREATE INDEX IF NOT EXISTS idx_tool_calls_tenant_tool ON public.tool_calls(tenant_id, tool_name, created_at DESC);

-- ── ECOMMERCE ENTITIES ──────────────────────────────────────────────────────

-- Extend existing public.products safely for optional Shopify catalog cache
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS shopify_product_id TEXT,
  ADD COLUMN IF NOT EXISTS handle TEXT,
  ADD COLUMN IF NOT EXISTS currency_code TEXT DEFAULT 'USD',
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();
CREATE INDEX IF NOT EXISTS idx_products_shopify_id ON public.products(shop_domain, shopify_product_id);

CREATE TABLE IF NOT EXISTS public.carts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id TEXT NOT NULL,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL,
  session_id TEXT,
  visitor_id TEXT,
  attribution_id TEXT,
  currency_code TEXT NOT NULL DEFAULT 'USD',
  subtotal_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  item_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'checkout_started', 'converted', 'abandoned')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, cart_id)
);
CREATE INDEX IF NOT EXISTS idx_carts_session ON public.carts(tenant_id, session_id);

CREATE TABLE IF NOT EXISTS public.cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id TEXT NOT NULL,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL,
  line_key TEXT,
  shopify_product_id TEXT,
  shopify_variant_id TEXT NOT NULL,
  product_title TEXT NOT NULL,
  variant_title TEXT,
  quantity INTEGER NOT NULL CHECK (quantity >= 0),
  unit_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  line_total NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  added_by_ai BOOLEAN NOT NULL DEFAULT false,
  recommended_message_id TEXT,
  recommended_tool_call_id TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, cart_id, shopify_variant_id)
);
CREATE INDEX IF NOT EXISTS idx_cart_items_cart ON public.cart_items(tenant_id, cart_id);

CREATE TABLE IF NOT EXISTS public.checkout_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  checkout_id TEXT NOT NULL,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL,
  cart_id TEXT,
  session_id TEXT,
  attribution_id TEXT,
  checkout_url TEXT,
  currency_code TEXT NOT NULL DEFAULT 'USD',
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  status TEXT NOT NULL DEFAULT 'started'
    CHECK (status IN ('started', 'completed', 'abandoned')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  UNIQUE (tenant_id, checkout_id)
);
CREATE INDEX IF NOT EXISTS idx_checkout_sessions_tenant ON public.checkout_sessions(tenant_id, started_at DESC);

-- Orders table: NEVER stores payment card numbers or payment credentials
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id TEXT NOT NULL,
  order_name TEXT NOT NULL,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL,
  customer_id TEXT,
  customer_email_hash TEXT,
  checkout_id TEXT,
  cart_id TEXT,
  currency_code TEXT NOT NULL DEFAULT 'USD',
  subtotal_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  total_tax NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  total_shipping NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  total_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  financial_status TEXT NOT NULL DEFAULT 'pending',
  fulfillment_status TEXT NOT NULL DEFAULT 'unfulfilled',
  shopify_created_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, order_id)
);
CREATE INDEX IF NOT EXISTS idx_orders_name ON public.orders(tenant_id, order_name);
CREATE INDEX IF NOT EXISTS idx_orders_created ON public.orders(tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id TEXT NOT NULL,
  line_item_id TEXT NOT NULL,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL,
  shopify_product_id TEXT,
  shopify_variant_id TEXT,
  title TEXT NOT NULL,
  variant_title TEXT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  line_total NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  UNIQUE (tenant_id, order_id, line_item_id)
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items(tenant_id, order_id);

CREATE TABLE IF NOT EXISTS public.order_attributions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attribution_id TEXT NOT NULL UNIQUE,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL,
  order_id TEXT NOT NULL,
  order_name TEXT,
  visitor_id TEXT,
  session_id TEXT,
  conversation_id TEXT,
  message_id TEXT,
  agent_run_id TEXT,
  tool_call_id TEXT,
  cart_id TEXT,
  checkout_id TEXT,
  attribution_category TEXT NOT NULL
    CHECK (attribution_category IN ('direct_ai', 'ai_assisted', 'organic')),
  currency_code TEXT NOT NULL DEFAULT 'USD',
  attributed_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, order_id)
);
CREATE INDEX IF NOT EXISTS idx_order_attributions_tenant_cat
  ON public.order_attributions(tenant_id, attribution_category, created_at DESC);

-- Enable RLS on all new Core & Ecommerce tables
ALTER TABLE public.shop_installations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tool_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checkout_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_attributions ENABLE ROW LEVEL SECURITY;
