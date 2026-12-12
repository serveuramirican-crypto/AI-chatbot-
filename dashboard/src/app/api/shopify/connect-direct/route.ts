import { NextRequest, NextResponse } from "next/server"
import {
  getShopifyConfig,
  sanitizeShopDomain,
  shopifyAdminFetch,
} from "@/lib/shopify"
import { setStoredShopifySession } from "@/lib/shopify-store"

export async function POST(req: NextRequest) {
  try {
    const config = getShopifyConfig()
    const body = (await req.json().catch(() => ({}))) as {
      shopDomain?: string
      accessToken?: string
      useClientCredentials?: boolean
    }

    const shop = sanitizeShopDomain(body.shopDomain || config.shopDomain)
    if (!shop) {
      return NextResponse.json(
        { error: "Invalid Shopify shop domain (*.myshopify.com)." },
        { status: 400 }
      )
    }

    let token = (body.accessToken || "").trim()

    if (!token && body.useClientCredentials) {
      if (!config.clientId || !config.clientSecret) {
        return NextResponse.json(
          { error: "SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET are required." },
          { status: 400 }
        )
      }

      const tokenRes = await fetch(`https://${shop}/admin/oauth/access_token`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "client_credentials",
          client_id: config.clientId,
          client_secret: config.clientSecret,
        }),
      })

      const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
        access_token?: string
        error_description?: string
        error?: string
      }

      if (!tokenRes.ok || !tokenJson.access_token) {
        return NextResponse.json(
          {
            error:
              tokenJson.error_description ||
              tokenJson.error ||
              "Client credentials grant not supported for this app; use OAuth Connect instead.",
          },
          { status: 400 }
        )
      }

      token = tokenJson.access_token
    }

    if (!token) {
      return NextResponse.json(
        { error: "Provide an Admin API access token or use OAuth Connect." },
        { status: 400 }
      )
    }

    const verify = await shopifyAdminFetch<{
      shop: { id: number; name: string; domain: string; myshopify_domain: string }
    }>(shop, token, "/shop.json")

    if (!verify.ok || !verify.data?.shop) {
      return NextResponse.json(
        { error: verify.error || "Failed to verify Shopify Admin API token." },
        { status: 401 }
      )
    }

    await setStoredShopifySession(shop, token)
    return NextResponse.json({
      connected: true,
      shop: verify.data.shop,
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unexpected error" },
      { status: 500 }
    )
  }
}
