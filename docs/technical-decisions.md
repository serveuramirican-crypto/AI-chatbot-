# Technical Decisions & Trade-Offs

## 1. Preserve Next.js 16 App Router + Supabase + Vercel AI SDK
- **Decision**: Build inside the existing Next.js 16 App Router (`dashboard/`) and Supabase Postgres stack rather than introducing a separate Remix/React Router Shopify app.
- **Justification**: Canvas Flow, `/widget`, `/chats` live takeover, and `/api/chat/agent` already run on Next.js + Supabase Realtime + Vercel AI SDK. Replacing the framework would break working features and duplicate infrastructure.

## 2. Shopify Admin GraphQL API `2026-10` (No New REST Endpoints)
- **Decision**: Standardize all new Admin API calls on `POST /admin/api/2026-10/graphql.json`.
- **Justification**: `2024-10` is sunset; `2026-10` is the current stable version (supported through Oct 2027) and provides typed fields (`ProductVariant.availableForSale`, `Order.fulfillments.trackingInfo`, `currentAppInstallation.accessScopes`) in single-roundtrip queries.
- **Scope Finding**: Verified empirically that `Order.fulfillments` & `trackingInfo` are covered by `read_orders` alone — `read_fulfillments` is omitted to follow least-privilege.

## 3. Shopify Ajax Cart API via Trusted Parent-Frame `postMessage` Bridge
- **Decision**: Use `widget-loader.js` as a strict parent-frame bridge to `/cart/add.js`, `/cart/change.js`, `/cart/clear.js`, `/cart.js`, and `/checkout` instead of creating a parallel Storefront API Cart flow.
- **Justification**: The customer's active browser cart cookie lives on the Shopify storefront origin (`1tiz0x-q8.myshopify.com`). Mutating it via the parent window ensures the native theme cart drawer, header counter, and Shopify `/checkout` stay 100% synchronized.
- **Security**: Mitigates cross-origin risks via `event.origin === host`, `event.source === iframe.contentWindow`, exact `targetOrigin`, `requestId` replay cache, `30s` timestamp skew limit, allowlisted actions, explicit customer confirmation UI, and post-mutation `/cart.js` verification.

## 4. Theme App Extension (App Embed Block) for Commercial Distribution
- **Decision**: Preserve the current `layout/theme.liquid` snippet during development and build a Shopify Theme App Extension (`target: "body"`) in Phase 5 for commercial rollout.
- **Justification**: App Embed Blocks require zero Liquid edits by merchants, survive theme switches, and comply with Shopify App Store standards.

## 5. Server-Side AES-256-GCM Encrypted Token Storage with Key Rotation
- **Decision**: Encrypt Shopify Admin API tokens in `shopify_connections` using AES-256-GCM with a dedicated `SHOPIFY_TOKEN_ENCRYPTION_KEY` and versioned keyring (`SHOPIFY_TOKEN_ENCRYPTION_KEYS_JSON`).
- **Justification**: Separates token encryption from `SHOPIFY_CLIENT_SECRET`, enables zero-downtime key rotation, and keeps tokens unreachable from browser/client state via RLS (`service_role` only).

## 6. Synchronous Idempotent Webhook Processing (No External Queue Initially)
- **Decision**: Process signed Shopify webhooks directly in `/api/shopify/webhooks` using `webhook_events.webhook_id` uniqueness for idempotency.
- **Justification**: Avoids unnecessary Redis/BullMQ infrastructure while guaranteeing at-most-once side effects on Vercel serverless. Can be upgraded to a queue later if webhook volume requires it.

## 7. Missing Major Technology Note: Semantic Vector Search (`pgvector`)
- **Current State**: `knowledge_sources` uses keyword matching.
- **Recommendation**: For stores with large FAQ/policy libraries (100+ pages), enable Supabase's built-in `pgvector` extension (`CREATE EXTENSION vector`) and an `embedding vector(1536)` column rather than adding a separate Pinecone/Qdrant service.
