import test from "node:test"
import assert from "node:assert/strict"
import {
  evaluateConditionNode,
  evaluateConditionRule,
  GraphGuardTracker,
  resolveDefaultAgentId,
} from "../graphEngine"

test("evaluateConditionRule handles string, numeric, empty, and regex operators", () => {
  const vars = {
    intent: "Return Request",
    order_total: "250",
    email: "buyer@example.com",
    empty_field: "",
  }

  assert.equal(
    evaluateConditionRule({ id: "1", variable: "{{intent}}", operator: "contains", value: "return" }, vars),
    true
  )
  assert.equal(
    evaluateConditionRule({ id: "2", variable: "order_total", operator: "gt", value: "100" }, vars),
    true
  )
  assert.equal(
    evaluateConditionRule({ id: "3", variable: "order_total", operator: "lte", value: "100" }, vars),
    false
  )
  assert.equal(
    evaluateConditionRule({ id: "4", variable: "empty_field", operator: "is_empty", value: "" }, vars),
    true
  )
  assert.equal(
    evaluateConditionRule({ id: "5", variable: "email", operator: "matches_regex", value: "^[^@]+@example\\.com$" }, vars),
    true
  )
})

test("evaluateConditionNode supports AND and OR logic", () => {
  const vars = { tier: "vip", total: "50" }

  assert.equal(
    evaluateConditionNode(
      {
        logic: "AND",
        rules: [
          { id: "a", variable: "tier", operator: "equals", value: "vip" },
          { id: "b", variable: "total", operator: "gt", value: "100" },
        ],
      },
      vars
    ),
    "false"
  )

  assert.equal(
    evaluateConditionNode(
      {
        logic: "OR",
        rules: [
          { id: "a", variable: "tier", operator: "equals", value: "vip" },
          { id: "b", variable: "total", operator: "gt", value: "100" },
        ],
      },
      vars
    ),
    "true"
  )
})

test("GraphGuardTracker stops infinite cycles and max graph steps", () => {
  const guard = new GraphGuardTracker({ maxGraphSteps: 10, maxNodeVisits: 3 })

  assert.equal(guard.recordStep("msg_1", "message").allowed, true)
  assert.equal(guard.recordStep("msg_1", "message").allowed, true)
  assert.equal(guard.recordStep("msg_1", "message").allowed, true)

  const fourth = guard.recordStep("msg_1", "message")
  assert.equal(fourth.allowed, false)
  assert.equal(fourth.reason, "cycle_detected")
})

test("GraphGuardTracker enforces bounded loop maxIterations, timeout, and early stop", () => {
  const guard = new GraphGuardTracker()
  const vars: Record<string, string> = {}

  const cfg = {
    maxIterations: 2,
    maxDurationMs: 10_000,
    counterVariable: "try_count",
  }

  const r1 = guard.evaluateLoop("loop_1", cfg, vars, 1000)
  assert.equal(r1.handle, "loop")
  assert.equal(r1.iteration, 1)
  assert.equal(vars.try_count, "1")

  const r2 = guard.evaluateLoop("loop_1", cfg, vars, 2000)
  assert.equal(r2.handle, "loop")
  assert.equal(r2.iteration, 2)
  assert.equal(vars.try_count, "2")

  const r3 = guard.evaluateLoop("loop_1", cfg, vars, 3000)
  assert.equal(r3.handle, "done")
  assert.equal(r3.reason, "max_iterations")

  // Early exit via stopVariable
  const earlyVars: Record<string, string> = { found: "false" }
  assert.equal(
    guard.evaluateLoop(
      "loop_2",
      { maxIterations: 5, maxDurationMs: 10_000, stopVariable: "found", stopOperator: "equals", stopValue: "true" },
      earlyVars,
      1000
    ).handle,
    "loop"
  )
  earlyVars.found = "true"
  const stopped = guard.evaluateLoop(
    "loop_2",
    { maxIterations: 5, maxDurationMs: 10_000, stopVariable: "found", stopOperator: "equals", stopValue: "true" },
    earlyVars,
    2000
  )
  assert.equal(stopped.handle, "done")
  assert.equal(stopped.reason, "stop_condition_met")
})

test("resolveDefaultAgentId avoids hardcoded agent fallback", () => {
  assert.equal(resolveDefaultAgentId({}), null)
  assert.equal(resolveDefaultAgentId({ a1: {}, a2: {} }), "a1")
  assert.equal(resolveDefaultAgentId({ a1: {}, a2: {} }, "a2"), "a2")
})
