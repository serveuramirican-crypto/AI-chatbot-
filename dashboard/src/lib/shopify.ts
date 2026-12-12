import crypto from "crypto"

export const SHOPIFY_API_VERSION = "2024-10"
export const SHOPIFY_SCOPES =
  "read_products,read_themes,write_themes,read_script_tags,write_script_tags"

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
