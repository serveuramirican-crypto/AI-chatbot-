import { NextResponse } from "next/server"
import { getShopifyConfig } from "@/lib/shopify"
import { getStoredShopifySession, setStoredShopifySession } from "@/lib/shopify-store"
import { syncAllShopifyProductsToKnowledgeBase } from "@/lib/shopify-sync"

async function tryRefreshClientCredentialsToken(shopDomain: string): Promise<string | null> {
  const config = getShopifyConfig()
  if (!config.clientId || !config.clientSecret || !shopDomain) return null
  try {
    const res = await fetch(`https://${shopDomain}/admin/oauth/access_token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: config.clientId,
        client_secret: config.clientSecret,
      }),
    })
    const json = (await res.json().catch(() => ({}))) as {
      access_token?: string
      scope?: string
    }
    if (res.ok && json.access_token) {
      const scopes = (json.scope || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
      await setStoredShopifySession(shopDomain, json.access_token, scopes)
      return json.access_token
    }
  } catch {}
  return null
}

export async function POST() {
  try {
    const config = getShopifyConfig()
    const session = await getStoredShopifySession()
    const shopDomain = session.shopDomain || config.shopDomain

    if (!shopDomain) {
      return NextResponse.json(
        {
          ok: false,
          needsReconnect: true,
          error: "No Shopify store domain configured. Please connect your Shopify store in Script Generator.",
        },
        { status: 400 }
      )
    }

    let token = session.accessToken
    if (!token) {
      const refreshed = await tryRefreshClientCredentialsToken(shopDomain)
      if (refreshed) token = refreshed
    }

    if (!token) {
      return NextResponse.json(
        {
          ok: false,
          needsReconnect: true,
          error: "Shopify store is not connected. Please reconnect your store in Script Generator.",
        },
        { status: 400 }
      )
    }

    let res = await syncAllShopifyProductsToKnowledgeBase(
      shopDomain,
      token,
      session.tenantId
    )

    // If stored token expired/revoked, attempt one automatic client_credentials refresh
    if (
      !res.ok &&
      res.error &&
      (res.error.toLowerCase().includes("invalid api key") ||
        res.error.toLowerCase().includes("access token") ||
        res.error.includes("401"))
    ) {
      const refreshed = await tryRefreshClientCredentialsToken(shopDomain)
      if (refreshed) {
        res = await syncAllShopifyProductsToKnowledgeBase(
          shopDomain,
          refreshed,
          session.tenantId
        )
      }
    }

    if (!res.ok) {
      const isAuthErr =
        res.error?.toLowerCase().includes("invalid api key") ||
        res.error?.toLowerCase().includes("access token")
      return NextResponse.json(
        {
          ok: false,
          needsReconnect: isAuthErr,
          error: isAuthErr
            ? `Shopify token for ${shopDomain} is invalid or expired. Please reconnect your store in Script Generator.`
            : res.error || "Sync failed",
        },
        { status: isAuthErr ? 401 : 500 }
      )
    }

    return NextResponse.json({
      ok: true,
      syncedCount: res.syncedCount,
      shopDomain,
    })
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || "Failed to sync Shopify products" },
      { status: 500 }
    )
  }
}
