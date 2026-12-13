# System Data Flow & Tool Orchestration

## 1. End-to-End Customer Journey (Storefront → Order → Analytics)

```mermaid
sequenceDiagram
  autonumber
  actor Customer
  participant Store as Shopify Storefront (widget-loader.js)
  participant Widget as Chat Widget (/widget)
  participant Agent as AI Agent (/api/chat/agent)
  participant ShopifyGQL as Shopify GraphQL (2026-10)
  participant Cart as Shopify Ajax Cart (/cart/*.js)
  participant Webhook as /api/shopify/webhooks
  participant Analytics as Supabase Analytics & Attribution

  Customer->>Store: Visits 1tiz0x-q8.myshopify.com
  Store->>Widget: Loads iframe (bottom-right 96x96)
  Customer->>Widget: Opens widget & sends message
  Widget->>Analytics: Log widget_opened (visitor_id, session_id)
  Widget->>Agent: POST /api/chat/agent (messages, sessionId)
  Agent->>ShopifyGQL: search_shopify_products(query)
  ShopifyGQL-->>Agent: Real products, variants, prices, availableForSale
  Agent-->>Widget: Product cards + <cart_proposal> (requiresConfirmation: true)
  Widget->>Analytics: Log product_recommended (message_id, tool_call_id)

  Customer->>Widget: Clicks "Confirm" on Add to Cart card
  Widget->>Store: postMessage(ai-chatbot-cart-request, requestId, exact targetOrigin)
  Store->>Cart: POST /cart/add.js + _ai_chatbot_* attributes
  Cart-->>Store: 200 OK
  Store->>Cart: GET /cart.js (verify item + quantity)
  Cart-->>Store: Verified cart payload (cart_id / token)
  Store-->>Widget: postMessage(ai-chatbot-cart-result, ok: true, cart)
  Widget->>Analytics: Log cart_add (cart_id, attribution_id, variant_id)

  Customer->>Widget: Clicks "Proceed to Checkout"
  Widget->>Store: postMessage(checkout:redirect)
  Widget->>Analytics: Log checkout_started
  Store->>Customer: Navigates to Shopify /checkout

  Customer->>Cart: Completes payment on Shopify Checkout
  Cart->>Webhook: POST /api/shopify/webhooks (orders/create, orders/paid + HMAC)
  Webhook->>Webhook: Verify HMAC-SHA256 & webhook_id idempotency
  Webhook->>Analytics: Match _ai_chatbot_attribution_id -> order_attributions + order_line_item_attributions
```

---

## 2. Internal AI Agent Tool-Calling Flow

1. **Tool Registration (`/api/chat/agent`)**:
   - Resolves `tenant_id` and `shop_domain` from the connected store (`getStoredShopifySession`).
   - Registers Zod-validated tool schemas (`search_shopify_products`, `get_shopify_product_details`, `compare_shopify_products`, `propose_cart_action`, `lookup_verified_order`, `create_return_request`, `create_support_ticket`, `escalate_to_human`).
2. **Backend Validation & Execution**:
   - LLM emits `tool_calls` in the loop (`maxSteps: 5`).
   - Each call is assigned an `agent_run_id` and `tool_call_id`.
   - Arguments are parsed and validated with **Zod** before touching Shopify or Supabase.
   - Read tools (`search_shopify_products`, `lookup_verified_order`) call Shopify GraphQL `2026-10` using the server-decrypted Admin token.
   - Mutation tools (`propose_cart_action`) **never** mutate Shopify directly — they return a `<cart_proposal>` payload requiring explicit customer click confirmation in `/widget`.
3. **Truthfulness Rule**:
   - If a scope is missing (e.g., `Access denied`) or an order fails email verification, the tool returns `{ ok: false, error }` and the agent reports the real status without fabricating success.

---

## 3. MCP Server Flow (`/api/mcp`)

```mermaid
flowchart LR
  Client["External / Internal MCP Client"] -->|"POST /api/mcp (Bearer Token + X-Shop-Domain)"| Auth["Tenant & Bearer Auth Guard"]
  Auth --> Router["JSON-RPC 2.0 Dispatcher (tools/list, tools/call)"]
  Router --> Tools["Tenant-Scoped Business Tools (search_products, get_product, lookup_verified_order, create_support_ticket)"]
  Tools --> GQL["Shopify GraphQL 2026-10"]
  Tools --> DB["Supabase (Scoped by tenant_id)"]
```

- **Authentication**: Requires server-side `MCP_SERVER_TOKEN` (and `X-Shop-Domain` header resolved to `tenant_id`).
- **Isolation**: Every tool call injects `tenant_id` and `shop_domain`; cross-tenant queries are rejected.

---

## 4. Optional WebMCP Storefront Flow (Feature-Flagged)

- Controlled by `NEXT_PUBLIC_ENABLE_WEBMCP=false` (disabled by default).
- Inside `widget-loader.js`, on initialization:
  1. Check `if (enableWebMCP && typeof navigator !== 'undefined' && navigator.modelContext && typeof navigator.modelContext.registerTool === 'function')`.
  2. Register safe storefront tools (`shopify_get_cart`, `shopify_search_catalog`, `shopify_propose_add_to_cart`) that route through the same validated `widget-loader.js` bridge and still require user confirmation for cart mutations.
  3. Degrade silently if `navigator.modelContext` is unsupported by the browser.
