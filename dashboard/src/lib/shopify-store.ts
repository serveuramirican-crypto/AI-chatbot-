import { cookies } from "next/headers"
import { getShopifyConfig, sanitizeShopDomain } from "./shopify"

const TOKEN_COOKIE = "shopify_admin_token"
const SHOP_COOKIE = "shopify_shop_domain"
const STATE_COOKIE = "shopify_oauth_state"
const RETURN_TO_COOKIE = "shopify_oauth_return_to"

export async function getStoredShopifySession(): Promise<{
  shopDomain: string
  accessToken: string
  source: "env" | "cookie" | "none"
}> {
  const config = getShopifyConfig()
  const envToken = (process.env.SHOPIFY_ADMIN_ACCESS_TOKEN || "").trim()

  if (envToken && config.shopDomain) {
    return {
      shopDomain: config.shopDomain,
      accessToken: envToken,
      source: "env",
    }
  }

  const cookieStore = await cookies()
  const token = cookieStore.get(TOKEN_COOKIE)?.value || ""
  const shop = sanitizeShopDomain(
    cookieStore.get(SHOP_COOKIE)?.value || config.shopDomain
  )

  if (token && shop) {
    return { shopDomain: shop, accessToken: token, source: "cookie" }
  }

  return { shopDomain: config.shopDomain, accessToken: "", source: "none" }
}

export async function setStoredShopifySession(
  shopDomain: string,
  accessToken: string
): Promise<void> {
  const cookieStore = await cookies()
  const isProd = process.env.NODE_ENV === "production"

  cookieStore.set(TOKEN_COOKIE, accessToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  })
  cookieStore.set(SHOP_COOKIE, shopDomain, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  })
}

export async function clearStoredShopifySession(): Promise<void> {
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
