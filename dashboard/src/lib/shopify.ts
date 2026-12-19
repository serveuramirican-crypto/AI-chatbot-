import crypto from "crypto"

export const SHOPIFY_API_VERSION = "2026-10"
export const SHOPIFY_SCOPES =
  "read_products,read_orders,read_themes,write_themes"

export const WIDGET_START_MARKER = "<!-- AI-CHATBOT-WIDGET-START -->"
export const WIDGET_END_MARKER = "<!-- AI-CHATBOT-WIDGET-END -->"

export interface ShopifyConfig {
  clientId: string
  clientSecret: string
  shopDomain: string
  themeId: string
}

export function sanitizeShopDomain(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/+$/, "")
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(cleaned)) {
    return ""
  }
  return cleaned
}

export function getShopifyConfig(): ShopifyConfig {
  return {
    clientId: (process.env.SHOPIFY_CLIENT_ID || "").trim(),
    clientSecret: (process.env.SHOPIFY_CLIENT_SECRET || "").trim(),
    shopDomain: sanitizeShopDomain(process.env.SHOPIFY_SHOP_DOMAIN || ""),
    themeId: (process.env.SHOPIFY_THEME_ID || "").trim(),
  }
}

export function verifyShopifyHmac(
  searchParams: URLSearchParams,
  clientSecret: string
): boolean {
  const hmac = searchParams.get("hmac")
  if (!hmac || !clientSecret) return false

  const entries: string[] = []
  searchParams.forEach((value, key) => {
    if (key !== "hmac" && key !== "signature") {
      entries.push(`${key}=${value}`)
    }
  })
  entries.sort()
  const message = entries.join("&")

  const generated = crypto
    .createHmac("sha256", clientSecret)
    .update(message)
    .digest("hex")

  const a = Buffer.from(generated, "utf8")
  const b = Buffer.from(hmac, "utf8")
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

export function verifyShopifyWebhookHmac(
  rawBody: string | Buffer,
  hmacHeader: string | null | undefined,
  clientSecret: string
): boolean {
  if (!hmacHeader || !clientSecret) return false
  const digest = crypto
    .createHmac("sha256", clientSecret)
    .update(rawBody)
    .digest("base64")

  const a = Buffer.from(digest, "utf8")
  const b = Buffer.from(hmacHeader.trim(), "utf8")
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

export type ShopifyErrorCode =
  | "INVALID_SHOP"
  | "AUTH_FAILED"
  | "MISSING_SCOPE"
  | "RATE_LIMITED"
  | "GRAPHQL_ERROR"
  | "NETWORK_ERROR"
  | "CONFIG_MISSING"

export interface ShopifyGraphQLErrorItem {
  message: string
  extensions?: Record<string, unknown>
}

export interface GraphQLResponse<T> {
  ok: boolean
  status: number
  data: T | null
  errors?: ShopifyGraphQLErrorItem[]
  error?: string
  errorCode?: ShopifyErrorCode
  retryAttempts?: number
  queryCost?: number
}

export interface ShopifyGraphQLOptions {
  maxRetries?: number
  baseDelayMs?: number
  fetchImpl?: typeof fetch
  sleepImpl?: (ms: number) => Promise<void>
  operationName?: string
  logger?: (entry: ShopifyApiLogEntry) => void
}

export interface ShopifyApiLogEntry {
  api: "admin_graphql" | "storefront_graphql"
  apiVersion: string
  shopDomain: string
  operationName: string
  status: number
  durationMs: number
  ok: boolean
  errorCode?: ShopifyErrorCode
  retryAttempts: number
  queryCost?: number
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms))

function extractOperationName(query: string, explicit?: string): string {
  if (explicit) return explicit
  const m = query.match(/(?:query|mutation)\s+([A-Za-z0-9_]+)/)
  return m?.[1] || "anonymous"
}

function defaultLogger(entry: ShopifyApiLogEntry) {
  if (process.env.NODE_ENV === "test") return
  console.info("[shopify-api]", JSON.stringify(entry))
}

function normalizeGraphQLErrors(
  errors: unknown
): ShopifyGraphQLErrorItem[] {
  if (Array.isArray(errors)) return errors
  if (typeof errors === "string" && errors.trim()) {
    return [{ message: errors }]
  }
  if (errors && typeof errors === "object") {
    return [{ message: JSON.stringify(errors) }]
  }
  return []
}

function isThrottledGraphQLError(errors?: ShopifyGraphQLErrorItem[]): boolean {
  const list = normalizeGraphQLErrors(errors)
  if (list.length === 0) return false
  return list.some(
    (e) =>
      e.extensions?.code === "THROTTLED" ||
      String(e.message ?? "").toLowerCase().includes("throttled")
  )
}

function isMissingScopeError(errors?: ShopifyGraphQLErrorItem[]): boolean {
  const list = normalizeGraphQLErrors(errors)
  if (list.length === 0) return false
  return list.some(
    (e) =>
      e.extensions?.code === "ACCESS_DENIED" ||
      String(e.message ?? "").toLowerCase().includes("access denied")
  )
}

async function executeShopifyGraphQL<T>(
  api: "admin_graphql" | "storefront_graphql",
  shopDomain: string,
  token: string,
  query: string,
  variables?: Record<string, unknown>,
  options?: ShopifyGraphQLOptions
): Promise<GraphQLResponse<T>> {
  const cleanShop = sanitizeShopDomain(shopDomain)
  const opName = extractOperationName(query, options?.operationName)
  const log = options?.logger || defaultLogger
  const startedAt = Date.now()

  if (!cleanShop) {
    const entry: ShopifyApiLogEntry = {
      api,
      apiVersion: SHOPIFY_API_VERSION,
      shopDomain: "(invalid)",
      operationName: opName,
      status: 400,
      durationMs: 0,
      ok: false,
      errorCode: "INVALID_SHOP",
      retryAttempts: 0,
    }
    log(entry)
    return {
      ok: false,
      status: 400,
      data: null,
      error: "Invalid shop domain",
      errorCode: "INVALID_SHOP",
      retryAttempts: 0,
    }
  }

  if (!token) {
    const code: ShopifyErrorCode =
      api === "storefront_graphql" ? "CONFIG_MISSING" : "AUTH_FAILED"
    const msg =
      api === "storefront_graphql"
        ? "Missing Storefront Access Token"
        : "Missing Admin API access token"
    log({
      api,
      apiVersion: SHOPIFY_API_VERSION,
      shopDomain: cleanShop,
      operationName: opName,
      status: 401,
      durationMs: 0,
      ok: false,
      errorCode: code,
      retryAttempts: 0,
    })
    return {
      ok: false,
      status: 401,
      data: null,
      error: msg,
      errorCode: code,
      retryAttempts: 0,
    }
  }

  const url =
    api === "admin_graphql"
      ? `https://${cleanShop}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`
      : `https://${cleanShop}/api/${SHOPIFY_API_VERSION}/graphql.json`

  const authHeaderName =
    api === "admin_graphql"
      ? "X-Shopify-Access-Token"
      : "X-Shopify-Storefront-Access-Token"

  const fetchFn = options?.fetchImpl || fetch
  const sleepFn = options?.sleepImpl || defaultSleep
  const maxRetries = options?.maxRetries ?? 2
  const baseDelayMs = options?.baseDelayMs ?? 300

  let attempt = 0
  while (true) {
    let res: Response
    try {
      res = await fetchFn(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          [authHeaderName]: token,
        },
        body: JSON.stringify({ query, variables }),
        cache: "no-store",
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error"
      log({
        api,
        apiVersion: SHOPIFY_API_VERSION,
        shopDomain: cleanShop,
        operationName: opName,
        status: 0,
        durationMs: Date.now() - startedAt,
        ok: false,
        errorCode: "NETWORK_ERROR",
        retryAttempts: attempt,
      })
      return {
        ok: false,
        status: 0,
        data: null,
        error: msg,
        errorCode: "NETWORK_ERROR",
        retryAttempts: attempt,
      }
    }

    const parsed = (await res.json().catch(() => null)) as {
      data?: T
      errors?: ShopifyGraphQLErrorItem[]
      extensions?: { cost?: { actualQueryCost?: number } }
    } | null

    const queryCost = parsed?.extensions?.cost?.actualQueryCost
    const isRateLimited =
      res.status === 429 || isThrottledGraphQLError(parsed?.errors)

    if (isRateLimited && attempt < maxRetries) {
      const retryAfterSec = Number(res.headers.get("retry-after") || "0")
      const waitMs =
        retryAfterSec > 0 ? retryAfterSec * 1000 : baseDelayMs * Math.pow(2, attempt)
      attempt += 1
      await sleepFn(waitMs)
      continue
    }

    const normalizedErrors = normalizeGraphQLErrors(parsed?.errors)

    if (isRateLimited) {
      log({
        api,
        apiVersion: SHOPIFY_API_VERSION,
        shopDomain: cleanShop,
        operationName: opName,
        status: res.status || 429,
        durationMs: Date.now() - startedAt,
        ok: false,
        errorCode: "RATE_LIMITED",
        retryAttempts: attempt,
        queryCost,
      })
      return {
        ok: false,
        status: res.status || 429,
        data: null,
        errors: normalizedErrors,
        error:
          normalizedErrors.map((e) => e.message).join("; ") ||
          "Shopify API rate limit exceeded",
        errorCode: "RATE_LIMITED",
        retryAttempts: attempt,
        queryCost,
      }
    }

    if (res.status === 401 || res.status === 403) {
      log({
        api,
        apiVersion: SHOPIFY_API_VERSION,
        shopDomain: cleanShop,
        operationName: opName,
        status: res.status,
        durationMs: Date.now() - startedAt,
        ok: false,
        errorCode: "AUTH_FAILED",
        retryAttempts: attempt,
      })
      return {
        ok: false,
        status: res.status,
        data: null,
        errors: normalizedErrors,
        error:
          normalizedErrors.map((e) => e.message).join("; ") ||
          `Shopify authentication failed (${res.status})`,
        errorCode: "AUTH_FAILED",
        retryAttempts: attempt,
      }
    }

    if (!res.ok || normalizedErrors.length > 0) {
      const code: ShopifyErrorCode = isMissingScopeError(normalizedErrors)
        ? "MISSING_SCOPE"
        : "GRAPHQL_ERROR"
      log({
        api,
        apiVersion: SHOPIFY_API_VERSION,
        shopDomain: cleanShop,
        operationName: opName,
        status: res.status,
        durationMs: Date.now() - startedAt,
        ok: false,
        errorCode: code,
        retryAttempts: attempt,
        queryCost,
      })
      return {
        ok: false,
        status: res.status,
        data: parsed?.data ?? null,
        errors: normalizedErrors,
        error:
          normalizedErrors.map((e) => e.message).join("; ") ||
          `Shopify GraphQL HTTP ${res.status}`,
        errorCode: code,
        retryAttempts: attempt,
        queryCost,
      }
    }

    log({
      api,
      apiVersion: SHOPIFY_API_VERSION,
      shopDomain: cleanShop,
      operationName: opName,
      status: res.status,
      durationMs: Date.now() - startedAt,
      ok: true,
      retryAttempts: attempt,
      queryCost,
    })

    return {
      ok: true,
      status: res.status,
      data: parsed?.data ?? null,
      retryAttempts: attempt,
      queryCost,
    }
  }
}

export async function shopifyGraphQL<T = Record<string, unknown>>(
  shopDomain: string,
  accessToken: string,
  query: string,
  variables?: Record<string, unknown>,
  options?: ShopifyGraphQLOptions
): Promise<GraphQLResponse<T>> {
  return executeShopifyGraphQL<T>(
    "admin_graphql",
    shopDomain,
    accessToken,
    query,
    variables,
    options
  )
}

export async function shopifyStorefrontGraphQL<T = Record<string, unknown>>(
  shopDomain: string,
  storefrontAccessToken: string,
  query: string,
  variables?: Record<string, unknown>,
  options?: ShopifyGraphQLOptions
): Promise<GraphQLResponse<T>> {
  return executeShopifyGraphQL<T>(
    "storefront_graphql",
    shopDomain,
    storefrontAccessToken,
    query,
    variables,
    options
  )
}

export async function shopifyAdminFetch<T = unknown>(
  shopDomain: string,
  accessToken: string,
  path: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
  const cleanShop = sanitizeShopDomain(shopDomain)
  if (!cleanShop) {
    return { ok: false, status: 400, data: null, error: "Invalid shop domain" }
  }

  const url = `https://${cleanShop}/admin/api/${SHOPIFY_API_VERSION}${path}`
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Access-Token": accessToken,
      ...(init?.headers || {}),
    },
    cache: "no-store",
  })

  const text = await res.text()
  let parsed: T | null = null
  try {
    parsed = text ? (JSON.parse(text) as T) : null
  } catch {
    parsed = null
  }

  if (!res.ok) {
    const errMsg =
      (parsed as { errors?: unknown } | null)?.errors
        ? JSON.stringify((parsed as { errors?: unknown }).errors)
        : text || `Shopify API error (${res.status})`
    return { ok: false, status: res.status, data: parsed, error: errMsg }
  }

  return { ok: true, status: res.status, data: parsed }
}

export function buildShopifyWidgetSnippet(host: string, projectId: string): string {
  const cleanHost = host.replace(/\/+$/, "")
  return `${WIDGET_START_MARKER}
<script>
  (function(d, t) {
    var v = d.createElement(t), s = d.getElementsByTagName(t)[0];
    v.onload = function() {
      if (window.initAIChatbot) {
        window.initAIChatbot({
          host: "${cleanHost}",
          projectId: "${projectId}",
          position: "bottom-right"
        });
      }
    };
    v.src = "${cleanHost}/widget-loader.js";
    v.type = "text/javascript";
    s.parentNode.insertBefore(v, s);
  })(document, 'script');
</script>
${WIDGET_END_MARKER}`
}

export function upsertWidgetInThemeLiquid(
  themeLiquid: string,
  snippet: string
): string {
  const markerRegex = new RegExp(
    `${WIDGET_START_MARKER}[\\s\\S]*?${WIDGET_END_MARKER}\\s*`,
    "g"
  )
  const stripped = themeLiquid.replace(markerRegex, "")

  if (stripped.includes("</body>")) {
    return stripped.replace("</body>", `${snippet}\n</body>`)
  }
  return `${stripped}\n${snippet}\n`
}

export function removeWidgetFromThemeLiquid(themeLiquid: string): string {
  const markerRegex = new RegExp(
    `\\n?${WIDGET_START_MARKER}[\\s\\S]*?${WIDGET_END_MARKER}\\n?`,
    "g"
  )
  return themeLiquid.replace(markerRegex, "\n")
}

export function hasWidgetInThemeLiquid(themeLiquid: string): boolean {
  return (
    themeLiquid.includes(WIDGET_START_MARKER) &&
    themeLiquid.includes(WIDGET_END_MARKER)
  )
}
