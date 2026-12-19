"use client"

import React from "react"
import { Repeat, Trash2, X } from "lucide-react"
import type { ConditionOperator, LoopNodeData } from "@/types/graphNode"

interface LoopSettingsPanelProps {
  data: LoopNodeData
  onChange: (updated: LoopNodeData) => void
  onDelete: () => void
  onClose?: () => void
}

const STOP_OPERATORS: { value: ConditionOperator; label: string }[] = [
  { value: "equals", label: "Equals (=)" },
  { value: "not_equals", label: "Not equals (!=)" },
  { value: "contains", label: "Contains" },
  { value: "is_not_empty", label: "Is not empty" },
  { value: "gt", label: "Greater than (>)" },
]

export default function LoopSettingsPanel({
  data,
  onChange,
  onDelete,
  onClose,
}: LoopSettingsPanelProps) {
  const cfg = data.config ?? { maxIterations: 3, maxDurationMs: 30000 }

  const updateConfig = (patch: Partial<LoopNodeData["config"]>) => {
    onChange({
      ...data,
      config: {
        ...cfg,
        ...patch,
      },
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
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400">
            <Repeat className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-white">Bounded Loop</h3>
            <p className="text-[10px] text-slate-400">Strict stop criteria required</p>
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
            placeholder="e.g. Retry Search Loop"
            className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white outline-none focus:border-indigo-500"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Max Iterations (1–25)
            </label>
            <input
              type="number"
              min={1}
              max={25}
              value={cfg.maxIterations ?? 3}
              onChange={(e) =>
                updateConfig({
                  maxIterations: Math.min(Math.max(Number(e.target.value) || 1, 1), 25),
                })
              }
              className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Max Duration (sec)
            </label>
            <input
              type="number"
              min={1}
              max={300}
              value={Math.round((cfg.maxDurationMs ?? 30000) / 1000)}
              onChange={(e) =>
                updateConfig({
                  maxDurationMs: Math.min(Math.max((Number(e.target.value) || 1) * 1000, 1000), 300_000),
                })
              }
              className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-300 mb-1">
            Counter Variable Name
          </label>
          <input
            type="text"
            value={cfg.counterVariable ?? "loop_iteration"}
            onChange={(e) => updateConfig({ counterVariable: e.target.value })}
            placeholder="loop_iteration"
            className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-mono text-white outline-none focus:border-indigo-500"
          />
        </div>

        <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2">
          <p className="text-[11px] font-semibold text-slate-200">
            Optional Early Exit Condition
          </p>
          <input
            type="text"
            value={cfg.stopVariable ?? ""}
            onChange={(e) => updateConfig({ stopVariable: e.target.value })}
            placeholder="Variable (e.g. search_found)"
            className="w-full rounded-lg border border-white/10 bg-[#0c0e14] px-2.5 py-1.5 text-xs font-mono text-white outline-none focus:border-indigo-500"
          />
          {cfg.stopVariable && (
            <>
              <select
                value={cfg.stopOperator ?? "equals"}
                onChange={(e) =>
                  updateConfig({ stopOperator: e.target.value as ConditionOperator })
                }
                className="w-full rounded-lg border border-white/10 bg-[#0c0e14] px-2.5 py-1.5 text-xs text-white outline-none focus:border-indigo-500"
              >
                {STOP_OPERATORS.map((op) => (
                  <option key={op.value} value={op.value}>
                    {op.label}
                  </option>
                ))}
              </select>
              {cfg.stopOperator !== "is_not_empty" && (
                <input
                  type="text"
                  value={cfg.stopValue ?? ""}
                  onChange={(e) => updateConfig({ stopValue: e.target.value })}
                  placeholder="Target value (e.g. true)"
                  className="w-full rounded-lg border border-white/10 bg-[#0c0e14] px-2.5 py-1.5 text-xs text-white outline-none focus:border-indigo-500"
                />
              )}
            </>
          )}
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
