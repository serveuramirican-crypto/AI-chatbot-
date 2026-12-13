import { NextRequest, NextResponse } from "next/server"
import {
  getShopifyConfig,
  sanitizeShopDomain,
  verifyShopifyHmac,
} from "@/lib/shopify"
import {
  getAndClearOAuthStateCookie,
  setStoredShopifySession,
} from "@/lib/shopify-store"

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
  const params = req.nextUrl.searchParams
  const origin = getPublicOrigin(req)

  const shop = sanitizeShopDomain(params.get("shop") || "")
  const code = params.get("code") || ""
  const state = params.get("state") || ""
  const { state: expectedState, returnTo } = await getAndClearOAuthStateCookie()

  if (!shop || !code) {
    return NextResponse.redirect(
      `${origin}${returnTo}?shopify=error&reason=missing_params`
    )
  }

  if (!expectedState || state !== expectedState) {
    return NextResponse.redirect(
      `${origin}${returnTo}?shopify=error&reason=invalid_state`
    )
  }

  if (!verifyShopifyHmac(params, config.clientSecret)) {
    return NextResponse.redirect(
      `${origin}${returnTo}?shopify=error&reason=invalid_hmac`
    )
  }

  const tokenRes = await fetch(`https://${shop}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
    }),
  })

  if (!tokenRes.ok) {
    return NextResponse.redirect(
      `${origin}${returnTo}?shopify=error&reason=token_exchange_failed`
    )
  }

  const tokenData = (await tokenRes.json()) as {
    access_token?: string
    scope?: string
  }
  if (!tokenData.access_token) {
    return NextResponse.redirect(
      `${origin}${returnTo}?shopify=error&reason=no_access_token`
    )
  }

  const scopes = (tokenData.scope || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)

  await setStoredShopifySession(shop, tokenData.access_token, scopes)
  return NextResponse.redirect(`${origin}${returnTo}?shopify=connected`)
}
