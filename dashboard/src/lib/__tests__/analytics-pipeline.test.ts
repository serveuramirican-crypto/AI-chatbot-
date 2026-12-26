import assert from "node:assert/strict"
import { estimateLlmCostUsd } from "../analytics/modelPricing"
import {
  computeAverage,
  computePercentile,
  computeRate,
  getRangeStartIso,
} from "../analytics/analyticsQueries"

// 1. Model pricing estimation
const gpt4oMiniCost = estimateLlmCostUsd("gpt-4o-mini", 1_000_000, 1_000_000)
assert.equal(gpt4oMiniCost, 0.75, "gpt-4o-mini 1M in + 1M out should equal $0.75")

const zeroCost = estimateLlmCostUsd("gpt-4o", 0, 0)
assert.equal(zeroCost, 0, "Zero tokens should cost $0")

// 2. Rate & average helpers
assert.equal(computeRate(3, 4), 75)
assert.equal(computeRate(1, 0), 0)
assert.equal(computeAverage([10, 20, 30]), 20)
assert.equal(computeAverage([]), 0)

// 3. Percentile helper
assert.equal(computePercentile([100, 200, 300, 400, 500], 95), 500)
assert.equal(computePercentile([], 95), 0)

// 4. Date range helper
assert.equal(getRangeStartIso("all"), null)
assert.ok(typeof getRangeStartIso("7d") === "string")

console.log("analytics-pipeline.test.ts: ALL CHECKS PASSED")
