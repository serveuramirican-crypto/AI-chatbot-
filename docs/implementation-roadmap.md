# Implementation Roadmap

```mermaid
flowchart LR
  P1["Phase 1: Multi-Tenant Core, 2026-10 GraphQL & Scopes (Done)"] --> P2["Phase 2: Architecture Docs & Live Catalog/Cart Bridge"]
  P2 --> P3["Phase 3: Verified Order Lookup, Returns & Support"]
  P3 --> P4["Phase 4: Attribution Pipeline & 8-Page Analytics Dashboard"]
  P4 --> P5["Phase 5: Theme App Extension, MCP Server & Optional WebMCP"]
```

---

## Phase 1: Audit, Multi-Tenant Core, Encrypted Tokens & GraphQL `2026-10` *(Completed & Activated)*
- **Delivered**:
  - Technical audit report (`audit_report.md`) and live `2026-10` GraphQL scope verification (`19` granted scopes including `read_products`, `read_orders`, `read_customers`, `read_inventory`).
  - Supabase migration `20260710_multi_tenant_shopify_core.sql` applied (`tenants`, `shopify_connections`, `webhook_events`).
  - AES-256-GCM token encryption with key rotation (`token-crypto.ts`), `/api/shopify/scopes`, and HMAC-verified idempotent `/api/shopify/webhooks`.

## Phase 2: Storefront Product Search, Variant Selection & Confirmed Ajax Cart Bridge
- **Scope**:
  - Live `2026-10` GraphQL catalog search (`shopify-catalog.ts`), Zod-validated tools in `/api/chat/agent`, strict `postMessage` Ajax Cart bridge (`cart-bridge.ts`, `widget-loader.js`), and confirmed cart UI in `/widget`.
- **Verification**: Live query test against `1tiz0x-q8.myshopify.com` (`GORILLA MODE`, `Energie Drink`, `SIGMA`, `Elite Motiv`), `8/8` unit tests, `tsc --noEmit`, `next build`.

## Phase 3: Customer Support, Verified Order Lookup, Returns & Escalation
- **Database**: `20260711_support_and_returns.sql` (`support_tickets`, `return_requests`).
- **Services & Tools**:
  - `shopify-orders.ts`: GraphQL `Order` lookup requiring `order_name` + `email` match with per-session/IP rate limiting (max 5 failed attempts / 15 min).
  - Agent tools: `lookup_verified_order`, `create_return_request` (human review only), `create_support_ticket`, `escalate_to_human` (sets `chat_sessions.is_taken_over = true` for live `/chats` handoff).
- **Dashboard**: Support Tickets & Return Requests review views.

## Phase 4: Sales Attribution Engine & 8-Section Analytics Dashboard
- **Database**: `20260712_analytics_attribution.sql` (`analytics_events`, `order_attributions`, `order_line_item_attributions`).
- **Pipeline**:
  - `/api/analytics` ingests `widget_opened`, `product_recommended`, `product_clicked`, `cart_add`, `checkout_started`, `ai_error`.
  - `/api/shopify/webhooks` processes `orders/create` & `orders/paid` to classify `direct_ai`, `ai_assisted`, and `organic` at order and line-item levels.
- **Dashboard (`/overview/*`)**:
  - Overview, Sales Performance, Cart & Checkout, Customer Support, AI Agent Activity, Product Performance, Cost & ROI, Quality & Reliability.

## Phase 5: Commercial Theme App Extension, MCP Server & Optional WebMCP
- **Theme App Extension**: `shopify.app.toml` + `extensions/ai-chatbot-embed/blocks/chatbot-embed.liquid` (`target: "body"`), keeping legacy `theme.liquid` bridge until explicitly approved to switch.
- **MCP Server**: `/api/mcp` (JSON-RPC 2.0, bearer-authenticated, tenant-scoped).
- **WebMCP**: Feature-flagged (`NEXT_PUBLIC_ENABLE_WEBMCP=false`) `navigator.modelContext` registration in `widget-loader.js`.
