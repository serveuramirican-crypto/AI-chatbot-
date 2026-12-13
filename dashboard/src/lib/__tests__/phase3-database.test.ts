import test from "node:test"
import assert from "node:assert/strict"
import {
  AnalyticsEventInputSchema,
  sanitizeAnalyticsPayload,
  toDecimalCost,
  toDecimalMoney,
} from "../../types/database"
import { maskEmail } from "../db/support"

test("toDecimalMoney and toDecimalCost produce decimal-safe strings and reject negatives", () => {
  assert.equal(toDecimalMoney(19.5), "19.50")
  assert.equal(toDecimalMoney("100"), "100.00")
  assert.equal(toDecimalCost(0.0023456), "0.002346")
  assert.throws(() => toDecimalMoney(-1))
  assert.throws(() => toDecimalMoney("abc"))
  assert.throws(() => toDecimalCost(-0.5))
})

test("sanitizeAnalyticsPayload strips PII fields recursively", () => {
  const cleaned = sanitizeAnalyticsPayload({
    product_id: "123",
    variant_id: "456",
    quantity: 2,
    email: "secret@example.com",
    phone: "+212600000000",
    card_number: "4111111111111111",
    nested: {
      customer_email: "hidden@example.com",
      currency: "MAD",
    },
  })

  assert.equal(cleaned.product_id, "123")
  assert.equal(cleaned.variant_id, "456")
  assert.equal(cleaned.quantity, 2)
  assert.equal("email" in cleaned, false)
  assert.equal("phone" in cleaned, false)
  assert.equal("card_number" in cleaned, false)
  assert.deepEqual(cleaned.nested, { currency: "MAD" })
})

test("AnalyticsEventInputSchema enforces required fields and idempotency_key", () => {
  const valid = AnalyticsEventInputSchema.safeParse({
    event_name: "cart_add",
    tenant_id: "550e8400-e29b-41d4-a716-446655440000",
    shop_domain: "1tiz0x-q8.myshopify.com",
    session_id: "sess-1",
    actor_type: "customer",
    idempotency_key: "cart_add:sess-1:req-1",
  })
  assert.equal(valid.success, true)

  const missingKey = AnalyticsEventInputSchema.safeParse({
    event_name: "cart_add",
    tenant_id: "550e8400-e29b-41d4-a716-446655440000",
    shop_domain: "1tiz0x-q8.myshopify.com",
  })
  assert.equal(missingKey.success, false)

  const badTenant = AnalyticsEventInputSchema.safeParse({
    event_name: "cart_add",
    tenant_id: "not-a-uuid",
    shop_domain: "1tiz0x-q8.myshopify.com",
    idempotency_key: "k1",
  })
  assert.equal(badTenant.success, false)
})

test("maskEmail hides local part of customer email", () => {
  assert.equal(maskEmail("bilal@example.com"), "bi***@example.com")
})
