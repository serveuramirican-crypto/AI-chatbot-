# System Architecture: Shopify AI Sales & Customer Support SaaS

## 1. High-Level System Diagram

```mermaid
flowchart TB
  subgraph Storefront["Shopify Storefront (e.g. 1tiz0x-q8.myshopify.com)"]
    Embed["Theme App Extension (App Embed Block) / Legacy theme.liquid"]
    Loader["widget-loader.js (Trusted Parent-Frame Bridge)"]
    WebMCP["Optional WebMCP Adapter (navigator.modelContext, Feature-Flagged)"]
    AjaxCart["Shopify Ajax Cart API (/cart/add.js, /cart/change.js, /cart.js, /checkout)"]
    Embed --> Loader
    Loader --> WebMCP
    Loader <-->|"Same-Origin Fetch + Cart Attributes"| AjaxCart
  end

  subgraph NextApp["Next.js 16 App Router (Vercel)"]
    WidgetUI["Floating Chat Widget (/widget, useWorkflowExecutor)"]
    DashboardUI["SaaS Dashboard (/overview/*, /chats, /canvas-flow, /knowledge-base, /script-generator)"]
    AgentAPI["AI Agent Orchestrator (/api/chat/agent, /api/chat)"]
    WorkflowAPI["Workflow & Prompt APIs (/api/chat/exit, /api/chat/prompt)"]
    ShopifyAPI["Shopify Integration (/api/shopify/auth, callback, status, scopes, install-widget, webhooks)"]
    AnalyticsAPI["Analytics Ingestion & Query (/api/analytics)"]
    MCPServer["MCP Server (/api/mcp — JSON-RPC 2.0)"]
  end

  subgraph ExternalAI["LLM & RAG Services"]
    AISDK["Vercel AI SDK / OpenRouter / OpenAI / Anthropic"]
  end

  subgraph ShopifyPlatform["Shopify Platform (API 2026-10)"]
    AdminGQL["Shopify GraphQL Admin API (2026-10)"]
    Webhooks["Signed Webhooks (orders/create, orders/paid, orders/fulfilled, app/uninstalled)"]
  end

  subgraph Supabase["Supabase (Multi-Tenant Postgres + Realtime)"]
    TenantDB["tenants, shopify_connections (AES-256-GCM), webhook_events"]
    ChatDB["workflows, agents, chat_sessions, chat_messages, widget_settings"]
    SupportDB["support_tickets, return_requests, knowledge_sources, products"]
    AnalyticsDB["analytics_events, order_attributions, order_line_item_attributions, usage_logs"]
  end

  Loader <-->|"Strict postMessage (origin + source + requestId + schema)"| WidgetUI
  WidgetUI <-->|"HTTPS JSON"| AgentAPI
  WidgetUI --> AnalyticsAPI
  AgentAPI --> AISDK
  AgentAPI <-->|"GraphQL 2026-10"| AdminGQL
  AgentAPI --> ChatDB
  AgentAPI --> SupportDB
  AgentAPI --> AnalyticsDB
  ShopifyAPI <-->|"GraphQL 2026-10 & OAuth"| AdminGQL
  Webhooks -->|"HMAC-SHA256"| ShopifyAPI
  ShopifyAPI --> TenantDB
  ShopifyAPI --> AnalyticsDB
  MCPServer <-->|"Tenant-Scoped Tools"| AdminGQL
  MCPServer --> SupportDB
  DashboardUI <--> Supabase
  DashboardUI --> AnalyticsAPI
```

---

## 2. Component Responsibilities (20 Core Areas)

| # | Component | Existing / New | Responsibilities |
| :--- | :--- | :--- | :--- |
| **1** | **Shopify Storefront Integration** | Existing + Commercial Upgrade | Legacy `layout/theme.liquid` snippet preserved; commercial version uses a **Shopify Theme App Extension** (`App Embed Block`, `target: "body"`) toggled in Theme Editor. |
| **2** | **Floating AI Chat Widget** | Existing (`widget/page.tsx`, `widget-loader.js`) | Cross-origin iframe anchored bottom-right (`96x96` closed, `460x760` open via `postMessage` resize), renders product cards, variant selectors, cart confirmation cards, and quick replies. |
| **3** | **AI Agent Orchestration** | Existing (`api/chat/agent/route.ts`, `useWorkflowExecutor.ts`) | Hybrid Canvas Flow + tool-calling loop (`maxSteps: 5`), manages conversation memory, Zod argument validation, and enforces confirmation before mutations. |
| **4** | **LLM Integration** | Existing (`ai`, `@openrouter/ai-sdk-provider`, `@ai-sdk/openai`, `@ai-sdk/anthropic`) | Multi-provider LLM execution with token & latency telemetry logged to `usage_logs` and `analytics_events`. |
| **5** | **RAG Knowledge Base** | Existing (`knowledge_sources`, `products`) | Searches store policies, FAQs, and uploaded docs (`search_knowledge_base`) scoped by `tenant_id` / `agentSourceIds`. *(Recommended future upgrade: `pgvector` embeddings in Supabase when doc volume grows.)* |
| **6** | **Shopify Product Search** | New (`shopify-catalog.ts`) | Live `2026-10` GraphQL `products` & `productByHandle` queries returning prices, descriptions, images, `availableForSale`, and numeric `variantId`s. |
| **7** | **Product Recommendation Engine** | Existing + New (`compareShopifyProducts`) | Matches customer intent (price, color, size, type) against live Shopify variants and supports 2–4 product side-by-side comparison. |
| **8** | **Shopify Cart Management** | New (`cart-bridge.ts`, `widget-loader.js`) | Strict `postMessage` parent-frame bridge executing allowlisted Shopify Ajax Cart actions (`cart:get`, `cart:add`, `cart:update`, `cart:remove`, `cart:clear`) only after explicit user confirmation and `/cart.js` verification. |
| **9** | **Shopify Checkout Redirection** | New (`checkout:redirect`) | Attaches `_ai_chatbot_*` attribution attributes to the Shopify cart and redirects the parent storefront window to `/checkout` (Shopify's secure hosted checkout). |
| **10** | **Order Confirmation & Tracking** | New (`shopify-orders.ts`, `webhooks/route.ts`) | Verifies customer identity (`order_name` + `email` with rate limiting) before querying `2026-10` GraphQL `Order` (`displayFulfillmentStatus`, `fulfillments.trackingInfo`). Receives `orders/create` & `orders/paid` webhooks. |
| **11** | **Customer Support Automation** | New (`support_tickets`, `return_requests`) | Answers FAQs, creates `return_requests` (`pending_review` for human approval — no auto-refunds), opens `support_tickets`, and escalates to `/chats` (`is_taken_over = true`). |
| **12** | **Internal Business Tools** | Existing + New (`shopify-agent-tools.ts`) | Zod-validated server functions callable by the AI agent (`search_shopify_products`, `get_shopify_product_details`, `compare_shopify_products`, `propose_cart_action`, `lookup_verified_order`, `create_return_request`, `create_support_ticket`, `escalate_to_human`). |
| **13** | **MCP Server** | New (`/api/mcp`) | Authenticated JSON-RPC 2.0 endpoint exposing read/support tools scoped by `tenant_id` & `shop_domain` for external/internal MCP clients. |
| **14** | **Optional WebMCP Integration** | New (Feature-Flagged `NEXT_PUBLIC_ENABLE_WEBMCP=false`) | Progressive enhancement in `widget-loader.js` registering storefront tools on `navigator.modelContext` only when browser support is detected and flag is enabled. |
| **15** | **Analytics Event Tracking** | New (`analytics_events`, `/api/analytics`) | Records backend-verified events with full traceability IDs (`tenant_id`, `shop_domain`, `visitor_id`, `session_id`, `conversation_id`, `message_id`, `agent_run_id`, `tool_call_id`, `cart_id`, `checkout_id`, `order_id`, `attribution_id`) and zero PII. |
| **16** | **Sales Attribution Engine** | New (`order_attributions`, `order_line_item_attributions`) | Classifies `orders/create` & `orders/paid` webhooks at order and line-item level into **Direct AI-attributed**, **AI-assisted**, or **Organic** sales. |
| **17** | **Client Analytics Dashboard** | Expanded (`/overview/*`) | 8 real-data pages under existing `(dashboard)` layout & `Sidebar.tsx`: Overview, Sales Performance, Cart & Checkout, Customer Support, AI Agent Activity, Product Performance, Cost & ROI, Quality & Reliability. |
| **18** | **Multi-Tenant Architecture** | Phase 1 Foundation (`tenants`, `shopify_connections`) | Every store has a `tenant_id` and `shop_domain`; all queries, webhooks, tools, and analytics are strictly isolated per tenant. |
| **19** | **Authentication & Authorization** | Existing + Hardened | Shopify OAuth (`HMAC-SHA256` + `state` cookie) & `client_credentials` on server; AES-256-GCM encrypted token storage with key rotation (`token-crypto.ts`); bearer auth on `/api/mcp`; rate-limited order verification. |
| **20** | **Logging & Monitoring** | Existing + New (`webhook_events`, `analytics_events`) | Structured server logs (no secrets/PII), idempotent `webhook_events` audit trail, AI latency/error tracking (`Quality & Reliability` dashboard). |

---

## 3. Database Tables & Multi-Tenant ER Diagram

```mermaid
erDiagram
  tenants ||--o{ shopify_connections : has
  tenants ||--o{ webhook_events : logs
  tenants ||--o{ chat_sessions : owns
  tenants ||--o{ analytics_events : tracks
  tenants ||--o{ order_attributions : attributes
  tenants ||--o{ support_tickets : receives
  tenants ||--o{ return_requests : receives
  order_attributions ||--o{ order_line_item_attributions : contains
  chat_sessions ||--o{ chat_messages : contains
```

- **Core Multi-Tenant**: `tenants`, `shopify_connections` (RLS server-only), `webhook_events` (unique `webhook_id`).
- **Existing Extended**: `workflows`, `agents`, `widget_settings`, `chat_sessions`, `chat_messages`, `knowledge_sources`, `products`, `usage_logs` (all with `tenant_id` + `shop_domain`).
- **Support**: `support_tickets`, `return_requests`.
- **Analytics & Attribution**: `analytics_events`, `order_attributions`, `order_line_item_attributions`.

---

## 4. Security Boundaries
1. **Browser / Storefront Origin**: Never receives Shopify Admin API tokens, `SHOPIFY_CLIENT_SECRET`, or LLM keys. Communicates with `/widget` only via strict `postMessage` (`event.origin` + `event.source` + `requestId` replay protection + `30s` TTL + allowlisted actions).
2. **Next.js Server (`/api/**`)**: Validates all AI tool arguments with Zod, enforces customer verification (`order_name` + `email` + rate limit) before order access, verifies Shopify OAuth & webhook HMACs with `crypto.timingSafeEqual`, and decrypts Shopify tokens on-demand using `SHOPIFY_TOKEN_ENCRYPTION_KEY`.
3. **Supabase Database**: `shopify_connections` and `webhook_events` have RLS enabled with **no `anon` policies** (accessible only via `service_role` on the server). Analytics payloads prohibit raw customer PII.
4. **Background Jobs**: Webhook processing is synchronous & idempotent on `/api/shopify/webhooks` (no external queue required initially; Vercel serverless + Supabase unique `webhook_id` handles retries cleanly).
