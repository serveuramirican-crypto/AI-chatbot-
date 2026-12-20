import { cookies } from "next/headers"
import { getShopifyConfig, sanitizeShopDomain } from "./shopify"
import { getSupabaseAdmin } from "./supabase-server"
import {
  decryptToken,
  encryptToken,
  hasTokenEncryptionConfigured,
} from "./token-crypto"

const TOKEN_COOKIE = "shopify_admin_token"
const SHOP_COOKIE = "shopify_shop_domain"
const STATE_COOKIE = "shopify_oauth_state"
const RETURN_TO_COOKIE = "shopify_oauth_return_to"

export interface StoredShopifySession {
  tenantId: string | null
  shopDomain: string
  accessToken: string
  source: "env" | "supabase" | "cookie" | "none"
}

export function getStorefrontAccessToken(): string {
  return (process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN || "").trim()
}

export async function getStoredShopifySession(
  requestedShop?: string
): Promise<StoredShopifySession> {
  const config = getShopifyConfig()
  const envToken = (process.env.SHOPIFY_ADMIN_ACCESS_TOKEN || "").trim()
  const targetShop = sanitizeShopDomain(requestedShop || config.shopDomain)

  // 1. Prefer server-side encrypted token in Supabase (multi-tenant ready)
  if (hasTokenEncryptionConfigured()) {
    const admin = getSupabaseAdmin()
    if (admin) {
      let query = admin
        .from("shopify_connections")
        .select("tenant_id, shop_domain, access_token_encrypted")

      if (targetShop) {
        query = query.eq("shop_domain", targetShop)
      } else {
        query = query.order("updated_at", { ascending: false }).limit(1)
      }

      const { data, error } = await query.maybeSingle()

      if (!error && data?.access_token_encrypted) {
        try {
          const { plaintext } = decryptToken(data.access_token_encrypted)
          return {
            tenantId: data.tenant_id ?? null,
            shopDomain: data.shop_domain,
            accessToken: plaintext,
            source: "supabase",
          }
        } catch (err) {
          console.error(
            "[shopify-store] Failed to decrypt stored token:",
            err instanceof Error ? err.message : "unknown error"
          )
        }
      }
    }
  }

  // 2. Fallback to httpOnly cookie session
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get(TOKEN_COOKIE)?.value || ""
    const shop = sanitizeShopDomain(
      cookieStore.get(SHOP_COOKIE)?.value || targetShop
    )

    if (token && shop) {
      return { tenantId: null, shopDomain: shop, accessToken: token, source: "cookie" }
    }
  } catch {
    // cookies() unavailable outside Next.js request scope (e.g., unit tests/background jobs)
  }

  // 3. Fallback to environment variable token
  if (envToken && targetShop) {
    return {
      tenantId: null,
      shopDomain: targetShop,
      accessToken: envToken,
      source: "env",
    }
  }

  return { tenantId: null, shopDomain: targetShop, accessToken: "", source: "none" }
}

export async function setStoredShopifySession(
  shopDomain: string,
  accessToken: string,
  scopes: string[] = []
): Promise<void> {
  const cleanShop = sanitizeShopDomain(shopDomain)
  if (!cleanShop || !accessToken) return

  // Persist encrypted token to Supabase when admin client + encryption key are available
  if (hasTokenEncryptionConfigured()) {
    const admin = getSupabaseAdmin()
    if (admin) {
      try {
        const { data: tenant } = await admin
          .from("tenants")
          .upsert(
            {
              shop_domain: cleanShop,
              status: "active",
              updated_at: new Date().toISOString(),
            },
            { onConflict: "shop_domain" }
          )
          .select("id")
          .single()

        if (tenant?.id) {
          const { encrypted, keyVersion } = encryptToken(accessToken)
          await admin.from("shopify_connections").upsert(
            {
              tenant_id: tenant.id,
              shop_domain: cleanShop,
              access_token_encrypted: encrypted,
              encryption_key_version: keyVersion,
              scopes,
              theme_id: getShopifyConfig().themeId || null,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "shop_domain" }
          )
        }
      } catch (err) {
        console.warn(
          "[shopify-store] Supabase persistence skipped:",
          err instanceof Error ? err.message : "unknown error"
        )
      }
    }
  }

  // Keep httpOnly cookie session as seamless fallback
  const cookieStore = await cookies()
  const isProd = process.env.NODE_ENV === "production"

  cookieStore.set(TOKEN_COOKIE, accessToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  })
  cookieStore.set(SHOP_COOKIE, cleanShop, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  })
}

export async function clearStoredShopifySession(shopDomain?: string): Promise<void> {
  const cleanShop = sanitizeShopDomain(shopDomain || getShopifyConfig().shopDomain)
  if (cleanShop) {
    const admin = getSupabaseAdmin()
    if (admin) {
      await admin
        .from("shopify_connections")
        .delete()
        .eq("shop_domain", cleanShop)
    }
  }

  const cookieStore = await cookies()
  cookieStore.delete(TOKEN_COOKIE)
  cookieStore.delete(SHOP_COOKIE)
}

export async function setOAuthStateCookie(
  state: string,
  returnTo = "/script-generator"
): Promise<void> {
  const cookieStore = await cookies()
  const isProd = process.env.NODE_ENV === "production"
  const safeReturnTo = returnTo.startsWith("/") ? returnTo : "/script-generator"
  cookieStore.set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 10,
  })
  cookieStore.set(RETURN_TO_COOKIE, safeReturnTo, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 10,
  })
}

export async function getAndClearOAuthStateCookie(): Promise<{
  state: string
  returnTo: string
}> {
  const cookieStore = await cookies()
  const state = cookieStore.get(STATE_COOKIE)?.value || ""
  const returnTo = cookieStore.get(RETURN_TO_COOKIE)?.value || "/script-generator"
  cookieStore.delete(STATE_COOKIE)
  cookieStore.delete(RETURN_TO_COOKIE)
  return {
    state,
    returnTo: returnTo.startsWith("/") ? returnTo : "/script-generator",
  }
}
