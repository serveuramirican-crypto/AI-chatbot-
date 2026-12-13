import test from "node:test"
import assert from "node:assert/strict"
import crypto from "node:crypto"
import {
  decryptToken,
  encryptToken,
  rotateEncryptedToken,
} from "../token-crypto"
import {
  SHOPIFY_API_VERSION,
  sanitizeShopDomain,
  verifyShopifyHmac,
  verifyShopifyWebhookHmac,
} from "../shopify"

const KEY_V1 = crypto.randomBytes(32)
const KEY_V2 = crypto.randomBytes(32)

test("SHOPIFY_API_VERSION is 2026-10", () => {
  assert.equal(SHOPIFY_API_VERSION, "2026-10")
})

test("AES-256-GCM encrypt, decrypt, and key rotation (v1 -> v2)", () => {
  const sampleToken = "shpat_test_token_value_123456"
  const ringV1 = { keys: { 1: KEY_V1 }, activeVersion: 1 }
  const { encrypted: encV1, keyVersion: ver1 } = encryptToken(sampleToken, ringV1)

  assert.equal(ver1, 1)
  assert.ok(encV1.startsWith("v1:"))
  assert.ok(!encV1.includes(sampleToken))

  const dec1 = decryptToken(encV1, ringV1)
  assert.equal(dec1.plaintext, sampleToken)
  assert.equal(dec1.keyVersion, 1)

  // Rotate to v2 while keeping v1 in keyring
  const ringV2 = { keys: { 1: KEY_V1, 2: KEY_V2 }, activeVersion: 2 }
  const rotated = rotateEncryptedToken(encV1, ringV2)
  assert.equal(rotated.rotated, true)
  assert.equal(rotated.keyVersion, 2)
  assert.ok(rotated.encrypted.startsWith("v2:"))

  const dec2 = decryptToken(rotated.encrypted, ringV2)
  assert.equal(dec2.plaintext, sampleToken)
  assert.equal(dec2.keyVersion, 2)

  // Tampered ciphertext must throw
  const tampered = rotated.encrypted.slice(0, -2) + "AA"
  assert.throws(() => decryptToken(tampered, ringV2))
})

test("Shopify Webhook HMAC verification accepts valid signature and rejects tampered body", () => {
  const secret = "test_client_secret"
  const rawBody = JSON.stringify({ id: 12345, name: "#1001" })
  const validHmac = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("base64")

  assert.equal(verifyShopifyWebhookHmac(rawBody, validHmac, secret), true)
  assert.equal(verifyShopifyWebhookHmac(rawBody + " ", validHmac, secret), false)
  assert.equal(verifyShopifyWebhookHmac(rawBody, "invalid_hmac", secret), false)
  assert.equal(verifyShopifyWebhookHmac(rawBody, null, secret), false)
})

test("Shopify OAuth HMAC verification and shop domain sanitization", () => {
  assert.equal(sanitizeShopDomain("https://1TIZ0X-Q8.myshopify.com/"), "1tiz0x-q8.myshopify.com")
  assert.equal(sanitizeShopDomain("evil.com"), "")

  const secret = "oauth_secret"
  const params = new URLSearchParams({
    code: "abc",
    shop: "1tiz0x-q8.myshopify.com",
    state: "xyz",
    timestamp: "1700000000",
  })
  const msg = "code=abc&shop=1tiz0x-q8.myshopify.com&state=xyz&timestamp=1700000000"
  const hmac = crypto.createHmac("sha256", secret).update(msg).digest("hex")
  params.set("hmac", hmac)

  assert.equal(verifyShopifyHmac(params, secret), true)
  params.set("shop", "other-shop.myshopify.com")
  assert.equal(verifyShopifyHmac(params, secret), false)
})
