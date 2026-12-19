export type ConditionOperator =
  | "equals"
  | "not_equals"
  | "contains"
  | "not_contains"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "is_empty"
  | "is_not_empty"
  | "matches_regex"

export interface ConditionRule {
  id: string
  variable: string
  operator: ConditionOperator
  value: string
}

export interface ConditionNodeConfig {
  logic: "AND" | "OR"
  rules: ConditionRule[]
}

export interface ConditionNodeData {
  id: string
  type: "condition"
  label: string
  config: ConditionNodeConfig
  position: { x: number; y: number }
}

export interface LoopNodeConfig {
  /** Hard stop criteria: max iterations allowed (1..25) */
  maxIterations: number
  /** Hard stop criteria: max elapsed wall-clock ms (1000..300000) */
  maxDurationMs: number
  /** Optional variable name to inspect for early exit */
  stopVariable?: string
  stopOperator?: ConditionOperator
  stopValue?: string
  /** Optional variable name updated with the 1-based iteration number */
  counterVariable?: string
}

export interface LoopNodeData {
  id: string
  type: "loop"
  label: string
  config: LoopNodeConfig
  position: { x: number; y: number }
}
