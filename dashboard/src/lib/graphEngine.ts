import type {
  ConditionNodeConfig,
  ConditionOperator,
  ConditionRule,
  LoopNodeConfig,
} from "../types/graphNode"

function normalizeVarKey(name: string): string {
  return name.trim().replace(/^\{+|\}+$/g, "").trim()
}

export const MAX_GRAPH_STEPS = 40
export const MAX_NODE_VISITS_DEFAULT = 8
export const MIN_LOOP_ITERATIONS = 1
export const MAX_LOOP_ITERATIONS = 25
export const DEFAULT_LOOP_MAX_DURATION_MS = 30_000

/**
 * Resolve a variable value from the workflow variable map using either
 * raw name or {{name}} syntax.
 */
export function resolveVariableValue(
  rawKey: string,
  variables: Record<string, string>
): string {
  const cleaned = normalizeVarKey(rawKey)
  if (!cleaned) return ""
  if (variables[cleaned] !== undefined) return String(variables[cleaned])
  if (variables[rawKey] !== undefined) return String(variables[rawKey])
  return ""
}

/**
 * Deterministically evaluate a single condition rule against workflow variables.
 */
export function evaluateConditionRule(
  rule: ConditionRule,
  variables: Record<string, string>
): boolean {
  const actual = resolveVariableValue(rule.variable, variables).trim()
  const expected = (rule.value ?? "").trim()
  const op: ConditionOperator = rule.operator

  switch (op) {
    case "is_empty":
      return actual.length === 0
    case "is_not_empty":
      return actual.length > 0
    case "equals":
      return actual.toLowerCase() === expected.toLowerCase()
    case "not_equals":
      return actual.toLowerCase() !== expected.toLowerCase()
    case "contains":
      return actual.toLowerCase().includes(expected.toLowerCase())
    case "not_contains":
      return !actual.toLowerCase().includes(expected.toLowerCase())
    case "gt":
    case "gte":
    case "lt":
    case "lte": {
      const numActual = Number(actual)
      const numExpected = Number(expected)
      if (!Number.isFinite(numActual) || !Number.isFinite(numExpected)) {
        return false
      }
      if (op === "gt") return numActual > numExpected
      if (op === "gte") return numActual >= numExpected
      if (op === "lt") return numActual < numExpected
      return numActual <= numExpected
    }
    case "matches_regex": {
      if (!expected) return false
      try {
        // Bound regex length to avoid pathological patterns
        if (expected.length > 150) return false
        const re = new RegExp(expected, "i")
        return re.test(actual)
      } catch {
        return false
      }
    }
    default:
      return false
  }
}

/**
 * Evaluate a Condition (If/Else) node and return the output handle ("true" | "false").
 */
export function evaluateConditionNode(
  config: ConditionNodeConfig | undefined,
  variables: Record<string, string>
): "true" | "false" {
  const rules = config?.rules ?? []
  if (rules.length === 0) return "false"

  const logic = config?.logic === "OR" ? "OR" : "AND"
  const matched =
    logic === "AND"
      ? rules.every((r) => evaluateConditionRule(r, variables))
      : rules.some((r) => evaluateConditionRule(r, variables))

  return matched ? "true" : "false"
}

export interface LoopEvaluationResult {
  handle: "loop" | "done"
  iteration: number
  reason: "continue" | "stop_condition_met" | "max_iterations" | "max_duration"
}

export interface GuardCheckResult {
  allowed: boolean
  reason?: "max_graph_steps" | "cycle_detected"
  message?: string
}

/**
 * Tracks graph execution steps, per-node visit counts (cycle guard),
 * and bounded loop state across a single workflow run.
 */
export class GraphGuardTracker {
  private totalSteps = 0
  private nodeVisits = new Map<string, number>()
  private loopState = new Map<string, { iterations: number; startedAt: number }>()
  private readonly maxGraphSteps: number
  private readonly maxNodeVisits: number

  constructor(options?: { maxGraphSteps?: number; maxNodeVisits?: number }) {
    this.maxGraphSteps = options?.maxGraphSteps ?? MAX_GRAPH_STEPS
    this.maxNodeVisits = options?.maxNodeVisits ?? MAX_NODE_VISITS_DEFAULT
  }

  getTotalSteps(): number {
    return this.totalSteps
  }

  recordStep(nodeId: string, nodeType?: string): GuardCheckResult {
    this.totalSteps += 1
    if (this.totalSteps > this.maxGraphSteps) {
      return {
        allowed: false,
        reason: "max_graph_steps",
        message: `Workflow stopped: exceeded maximum graph steps (${this.maxGraphSteps}).`,
      }
    }

    const visits = (this.nodeVisits.get(nodeId) ?? 0) + 1
    this.nodeVisits.set(nodeId, visits)

    // Bounded loop nodes manage their own iteration cap; other nodes use maxNodeVisits
    const visitLimit =
      nodeType === "loop" ? MAX_LOOP_ITERATIONS + 1 : this.maxNodeVisits

    if (visits > visitLimit) {
      return {
        allowed: false,
        reason: "cycle_detected",
        message: `Workflow stopped: node "${nodeId}" visited ${visits} times (cycle guard limit ${visitLimit}).`,
      }
    }

    return { allowed: true }
  }

  evaluateLoop(
    nodeId: string,
    config: LoopNodeConfig | undefined,
    variables: Record<string, string>,
    nowMs: number = Date.now()
  ): LoopEvaluationResult {
    const rawMax = Number(config?.maxIterations ?? 3)
    const maxIterations = Math.min(
      Math.max(Number.isFinite(rawMax) ? Math.floor(rawMax) : 3, MIN_LOOP_ITERATIONS),
      MAX_LOOP_ITERATIONS
    )
    const rawDuration = Number(config?.maxDurationMs ?? DEFAULT_LOOP_MAX_DURATION_MS)
    const maxDurationMs = Math.max(
      Number.isFinite(rawDuration) ? rawDuration : DEFAULT_LOOP_MAX_DURATION_MS,
      1000
    )

    let state = this.loopState.get(nodeId)
    if (!state) {
      state = { iterations: 0, startedAt: nowMs }
      this.loopState.set(nodeId, state)
    }

    // 1. Check optional early stop variable condition
    if (config?.stopVariable && config.stopOperator) {
      const met = evaluateConditionRule(
        {
          id: "loop_stop",
          variable: config.stopVariable,
          operator: config.stopOperator,
          value: config.stopValue ?? "",
        },
        variables
      )
      if (met) {
        this.loopState.delete(nodeId)
        return {
          handle: "done",
          iteration: state.iterations,
          reason: "stop_condition_met",
        }
      }
    }

    // 2. Check max iterations stop criteria
    if (state.iterations >= maxIterations) {
      this.loopState.delete(nodeId)
      return {
        handle: "done",
        iteration: state.iterations,
        reason: "max_iterations",
      }
    }

    // 3. Check max duration stop criteria
    if (state.iterations > 0 && nowMs - state.startedAt >= maxDurationMs) {
      this.loopState.delete(nodeId)
      return {
        handle: "done",
        iteration: state.iterations,
        reason: "max_duration",
      }
    }

    // 4. Advance loop counter and continue
    state.iterations += 1
    const counterVar = normalizeVarKey(config?.counterVariable || "loop_iteration")
    if (counterVar) {
      variables[counterVar] = String(state.iterations)
    }

    return {
      handle: "loop",
      iteration: state.iterations,
      reason: "continue",
    }
  }
}

/**
 * Resolve the default agent ID for direct fallback without relying on a hardcoded ID.
 */
export function resolveDefaultAgentId(
  agentsMap: Record<string, unknown>,
  preferredAgentId?: string | null
): string | null {
  if (preferredAgentId && agentsMap[preferredAgentId]) {
    return preferredAgentId
  }
  const ids = Object.keys(agentsMap)
  return ids.length > 0 ? ids[0] : null
}
