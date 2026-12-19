"use client"

import React from "react"
import { GitBranch, Plus, Trash2, X } from "lucide-react"
import type { ConditionNodeData, ConditionOperator, ConditionRule } from "@/types/graphNode"

interface ConditionSettingsPanelProps {
  data: ConditionNodeData
  onChange: (updated: ConditionNodeData) => void
  onDelete: () => void
  onClose?: () => void
}

const OPERATORS: { value: ConditionOperator; label: string }[] = [
  { value: "equals", label: "Equals (=)" },
  { value: "not_equals", label: "Not equals (!=)" },
  { value: "contains", label: "Contains" },
  { value: "not_contains", label: "Does not contain" },
  { value: "gt", label: "Greater than (>)" },
  { value: "gte", label: "Greater or equal (>=)" },
  { value: "lt", label: "Less than (<)" },
  { value: "lte", label: "Less or equal (<=)" },
  { value: "is_empty", label: "Is empty" },
  { value: "is_not_empty", label: "Is not empty" },
  { value: "matches_regex", label: "Matches regex" },
]

export default function ConditionSettingsPanel({
  data,
  onChange,
  onDelete,
  onClose,
}: ConditionSettingsPanelProps) {
  const rules = data.config?.rules ?? []
  const logic = data.config?.logic ?? "AND"

  const updateConfig = (patch: Partial<ConditionNodeData["config"]>) => {
    onChange({
      ...data,
      config: {
        ...data.config,
        ...patch,
      },
    })
  }

  const addRule = () => {
    const newRule: ConditionRule = {
      id: `rule_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      variable: "",
      operator: "equals",
      value: "",
    }
    updateConfig({ rules: [...rules, newRule] })
  }

  const updateRule = (id: string, patch: Partial<ConditionRule>) => {
    updateConfig({
      rules: rules.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    })
  }

  const removeRule = (id: string) => {
    updateConfig({
      rules: rules.filter((r) => r.id !== id),
    })
  }

  return (
    <aside
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      className="fixed right-4 top-20 z-40 w-[340px] max-h-[calc(100vh-110px)] flex flex-col rounded-2xl border border-white/10 bg-[#121620]/95 backdrop-blur-xl text-slate-100 shadow-2xl overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/20 text-sky-400">
            <GitBranch className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-white">If / Else Condition</h3>
            <p className="text-[10px] text-slate-400">Deterministic $0 graph routing</p>
          </div>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div>
          <label className="block text-[11px] font-semibold text-slate-300 mb-1">
            Node Label
          </label>
          <input
            type="text"
            value={data.label || ""}
            onChange={(e) => onChange({ ...data, label: e.target.value })}
            placeholder="e.g. Check Order Total"
            className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white outline-none focus:border-sky-500"
          />
        </div>

        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-slate-300">Match Mode</span>
          <div className="flex rounded-lg bg-white/5 p-0.5 border border-white/10">
            {(["AND", "OR"] as const).map((mode) => (
              <button
                key={mode}
                onClick={() => updateConfig({ logic: mode })}
                className={`px-2.5 py-1 text-[10px] font-bold rounded-md transition ${
                  logic === mode
                    ? "bg-sky-500 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-300">Rules</span>
            <button
              onClick={addRule}
              className="flex items-center gap-1 rounded-lg bg-sky-500/20 px-2 py-1 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/30 transition"
            >
              <Plus className="h-3 w-3" /> Add Rule
            </button>
          </div>

          {rules.length === 0 && (
            <p className="rounded-xl border border-dashed border-white/10 p-3 text-center text-[11px] text-slate-400">
              No rules yet. Click &quot;Add Rule&quot; to branch on workflow variables (e.g.{" "}
              <code className="text-sky-300">last_utterance</code> or{" "}
              <code className="text-sky-300">loop_iteration</code>).
            </p>
          )}

          {rules.map((rule, idx) => (
            <div
              key={rule.id}
              className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Rule {idx + 1}
                </span>
                <button
                  onClick={() => removeRule(rule.id)}
                  className="text-slate-400 hover:text-rose-400 transition"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <input
                type="text"
                value={rule.variable}
                onChange={(e) => updateRule(rule.id, { variable: e.target.value })}
                placeholder="Variable name (e.g. intent)"
                className="w-full rounded-lg border border-white/10 bg-[#0c0e14] px-2.5 py-1.5 text-xs font-mono text-white outline-none focus:border-sky-500"
              />

              <select
                value={rule.operator}
                onChange={(e) =>
                  updateRule(rule.id, { operator: e.target.value as ConditionOperator })
                }
                className="w-full rounded-lg border border-white/10 bg-[#0c0e14] px-2.5 py-1.5 text-xs text-white outline-none focus:border-sky-500"
              >
                {OPERATORS.map((op) => (
                  <option key={op.value} value={op.value}>
                    {op.label}
                  </option>
                ))}
              </select>

              {rule.operator !== "is_empty" && rule.operator !== "is_not_empty" && (
                <input
                  type="text"
                  value={rule.value}
                  onChange={(e) => updateRule(rule.id, { value: e.target.value })}
                  placeholder="Expected value"
                  className="w-full rounded-lg border border-white/10 bg-[#0c0e14] px-2.5 py-1.5 text-xs text-white outline-none focus:border-sky-500"
                />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Footer */}
      <div className="border-t border-white/10 p-3 flex justify-end">
        <button
          onClick={onDelete}
          className="flex items-center gap-1.5 rounded-lg bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/25 transition"
        >
          <Trash2 className="h-3.5 w-3.5" /> Delete Node
        </button>
      </div>
    </aside>
  )
}
