import { NextResponse } from "next/server"
import {
  getShopifyConfig,
  hasWidgetInThemeLiquid,
  shopifyAdminFetch,
} from "@/lib/shopify"
import {
  clearStoredShopifySession,
  getStoredShopifySession,
} from "@/lib/shopify-store"

export async function GET() {
  const config = getShopifyConfig()
  const session = await getStoredShopifySession()

  const base = {
    configured: Boolean(config.clientId && config.clientSecret && config.shopDomain),
    shopDomain: session.shopDomain || config.shopDomain,
    themeId: config.themeId,
    connected: false,
    source: session.source,
    shopInfo: null as null | { name: string; domain: string; myshopify_domain: string },
    themeInfo: null as null | { id: number; name: string; role: string },
    widgetInstalled: false,
    error: null as string | null,
  }

  if (!session.accessToken || !base.shopDomain) {
    return NextResponse.json(base)
  }

  const shopRes = await shopifyAdminFetch<{
    shop: { name: string; domain: string; myshopify_domain: string }
  }>(base.shopDomain, session.accessToken, "/shop.json")

  if (!shopRes.ok || !shopRes.data?.shop) {
    return NextResponse.json({
      ...base,
      error: shopRes.error || "Stored token is invalid or expired.",
    })
  }

  base.connected = true
  base.shopInfo = shopRes.data.shop

  if (config.themeId) {
    const themeRes = await shopifyAdminFetch<{
      theme: { id: number; name: string; role: string }
    }>(base.shopDomain, session.accessToken, `/themes/${config.themeId}.json`)

    if (themeRes.ok && themeRes.data?.theme) {
      base.themeInfo = themeRes.data.theme
    }

    const assetRes = await shopifyAdminFetch<{
      asset: { value?: string }
    }>(
      base.shopDomain,
      session.accessToken,
      `/themes/${config.themeId}/assets.json?asset[key]=layout/theme.liquid`
    )

    if (assetRes.ok && assetRes.data?.asset?.value) {
      base.widgetInstalled = hasWidgetInThemeLiquid(assetRes.data.asset.value)
    }
  }

  return NextResponse.json(base)
}

export async function DELETE() {
  await clearStoredShopifySession()
  return NextResponse.json({ connected: false })
}
