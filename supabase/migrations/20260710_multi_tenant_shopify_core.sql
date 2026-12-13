-- ============================================================================
-- Phase 1 Migration: Multi-Tenant Shopify Core, Encrypted Tokens & Webhooks
-- ============================================================================

-- 1. Tenants table (1 row per Shopify store / workspace)
CREATE TABLE IF NOT EXISTS public.tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_domain TEXT NOT NULL UNIQUE,
  name TEXT,
  plan TEXT NOT NULL DEFAULT 'starter',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'uninstalled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Encrypted Shopify Admin API connections (server-only via service_role)
CREATE TABLE IF NOT EXISTS public.shopify_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  shop_domain TEXT NOT NULL UNIQUE,
  access_token_encrypted TEXT NOT NULL,
  encryption_key_version INTEGER NOT NULL DEFAULT 1,
  scopes TEXT[] NOT NULL DEFAULT '{}',
  theme_id TEXT,
  installed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shopify_connections_tenant_id
  ON public.shopify_connections(tenant_id);

-- 3. Idempotent Shopify webhook log
CREATE TABLE IF NOT EXISTS public.webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
  shop_domain TEXT NOT NULL,
  webhook_id TEXT NOT NULL UNIQUE,
  topic TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'processed' CHECK (status IN ('processed', 'ignored', 'failed')),
  error_message TEXT,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_webhook_events_shop_topic
  ON public.webhook_events(shop_domain, topic, processed_at DESC);

-- 4. Multi-tenant readiness columns on existing tables (nullable for backward compatibility)
ALTER TABLE public.workflows
  ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS shop_domain TEXT;

ALTER TABLE public.chat_sessions
  ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS shop_domain TEXT;

ALTER TABLE public.chat_messages
  ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS shop_domain TEXT;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS shop_domain TEXT;

ALTER TABLE public.usage_logs
  ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS shop_domain TEXT;

ALTER TABLE public.widget_settings
  ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS shop_domain TEXT;

CREATE INDEX IF NOT EXISTS idx_workflows_shop_domain ON public.workflows(shop_domain);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_shop_domain ON public.chat_sessions(shop_domain);
CREATE INDEX IF NOT EXISTS idx_products_shop_domain ON public.products(shop_domain);

-- 5. Strict Row Level Security: shopify_connections & webhook_events are server-only
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shopify_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;

-- Note: service_role bypasses RLS automatically. No anon/public policies are
-- granted on shopify_connections or webhook_events so encrypted tokens and
-- webhook payloads are never readable from client-side anon keys.
