import crypto from "crypto"
import { NextRequest, NextResponse } from "next/server"
import {
  getShopifyConfig,
  sanitizeShopDomain,
  SHOPIFY_SCOPES,
} from "@/lib/shopify"
import { setOAuthStateCookie } from "@/lib/shopify-store"

function getPublicOrigin(req: NextRequest): string {
  const forwardedHost = req.headers.get("x-forwarded-host")
  const forwardedProto = req.headers.get("x-forwarded-proto") || "https"
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`
  }
  return req.nextUrl.origin
}

export async function GET(req: NextRequest) {
  const config = getShopifyConfig()
  const shopParam = req.nextUrl.searchParams.get("shop")
  const shop = shopParam ? sanitizeShopDomain(shopParam) : config.shopDomain

  if (!config.clientId || !config.clientSecret) {
    return NextResponse.json(
      { error: "SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET are not configured." },
      { status: 500 }
    )
  }

  if (!shop) {
    return NextResponse.json(
      { error: "Invalid or missing Shopify shop domain (*.myshopify.com)." },
      { status: 400 }
    )
  }

  const state = crypto.randomBytes(16).toString("hex")
  const returnTo = req.nextUrl.searchParams.get("returnTo") || "/script-generator"
  await setOAuthStateCookie(state, returnTo)

  const origin = getPublicOrigin(req)
  const redirectUri = `${origin}/api/shopify/callback`

  const authUrl = new URL(`https://${shop}/admin/oauth/authorize`)
  authUrl.searchParams.set("client_id", config.clientId)
  authUrl.searchParams.set("scope", SHOPIFY_SCOPES)
  authUrl.searchParams.set("redirect_uri", redirectUri)
  authUrl.searchParams.set("state", state)

  return NextResponse.redirect(authUrl.toString())
}
