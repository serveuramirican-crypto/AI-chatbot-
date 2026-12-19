"use client"

import React from "react"
import { GitBranch } from "lucide-react"
import ConnectorHandle from "./ConnectorHandle"
import type { ConditionNodeData } from "@/types/graphNode"

export const COND_NODE_WIDTH = 268
export const COND_NODE_HEADER_H = 38
export const COND_NODE_BODY_H = 52
export const COND_ROW_H = 32
export const COND_ROW_GAP = 4
export const COND_PADDING_BOTTOM = 8

interface ConditionNodeProps {
  data: ConditionNodeData
  isActive: boolean
  onClick: (e: React.MouseEvent) => void
  onPortMouseDown?: (e: React.MouseEvent, handleId?: string) => void
  onPortClick?: (e: React.MouseEvent, handleId?: string) => void
  connectedHandles?: Set<string>
  hasIncoming?: boolean
}

export default function ConditionNode({
  data,
  isActive,
  onClick,
  onPortMouseDown,
  onPortClick,
  connectedHandles = new Set(),
  hasIncoming = false,
}: ConditionNodeProps) {
  const rules = data.config?.rules ?? []
  const logic = data.config?.logic ?? "AND"

  const summary =
    rules.length > 0
      ? `${rules.length} rule${rules.length > 1 ? "s" : ""} (${logic})`
      : "No condition rules set"

  const outputs: { id: "true" | "false"; label: string; dotClass: string; badgeClass: string }[] = [
    {
      id: "true",
      label: "TRUE · Match",
      dotClass: "bg-emerald-500",
      badgeClass: "text-emerald-700 bg-emerald-50 border-emerald-200",
    },
    {
      id: "false",
      label: "FALSE · Else",
      dotClass: "bg-rose-500",
      badgeClass: "text-rose-700 bg-rose-50 border-rose-200",
    },
  ]

  return (
    <div className="relative flex items-start select-none group">
      <ConnectorHandle
        isTarget={true}
        connected={hasIncoming}
        onClick={onPortClick ?? ((e) => e.preventDefault())}
        onMouseDown={onPortMouseDown ?? ((e) => e.preventDefault())}
        color="sky"
      />

      <div
        onClick={onClick}
        style={{ width: COND_NODE_WIDTH }}
        className={`
          rounded-2xl bg-white shadow-[0_10px_25px_-5px_rgba(0,0,0,0.1),0_8px_10px_-6px_rgba(0,0,0,0.05)]
          border transition-all duration-200 cursor-pointer overflow-hidden
          hover:shadow-[0_16px_32px_-6px_rgba(0,0,0,0.15)]
          ${isActive ? "border-sky-500 ring-4 ring-sky-500/20 shadow-[0_0_25px_rgba(14,165,233,0.25)]" : "border-slate-200/90 hover:border-slate-300"}
        `}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-sky-50/70 via-sky-50/30 to-white px-3.5"
          style={{ height: COND_NODE_HEADER_H }}
        >
          <div className="flex items-center gap-2">
            <div className="flex h-5 w-5 items-center justify-center rounded-md bg-sky-500/10 border border-sky-500/20 text-sky-600 shadow-xs">
              <GitBranch className="h-3 w-3" />
            </div>
            <span className="text-xs font-bold text-slate-800 tracking-tight truncate max-w-[140px]">
              {data.label || "If / Else"}
            </span>
          </div>
          <span className="text-[10px] font-semibold text-sky-600 bg-sky-50 px-1.5 py-0.5 rounded border border-sky-200">
            0$ Logic
          </span>
        </div>

        {/* Body */}
        <div className="px-3 flex items-center" style={{ height: COND_NODE_BODY_H }}>
          <div className="w-full rounded-xl bg-slate-50/90 border border-slate-100/90 px-2.5 py-1.5">
            <p className="text-[11px] font-semibold text-slate-700 truncate">{summary}</p>
            {rules[0] && (
              <p className="text-[10px] font-mono text-slate-500 truncate">
                {rules[0].variable || "var"} {rules[0].operator} {rules[0].value}
              </p>
            )}
          </div>
        </div>

        {/* Output rows */}
        <div
          className="px-2.5 space-y-1"
          style={{ paddingBottom: COND_PADDING_BOTTOM }}
        >
          {outputs.map((out) => (
            <div
              key={out.id}
              style={{ height: COND_ROW_H }}
              className={`flex items-center justify-between rounded-lg border px-2.5 text-[11px] font-semibold ${out.badgeClass}`}
            >
              <span className="flex items-center gap-1.5">
                <span className={`h-1.5 w-1.5 rounded-full ${out.dotClass}`} />
                {out.label}
              </span>
              <span className="text-[9px] uppercase tracking-wider opacity-70">
                {connectedHandles.has(out.id) ? "Wired" : "Open"}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Output handles */}
      {outputs.map((out, idx) => {
        const top =
          COND_NODE_HEADER_H +
          COND_NODE_BODY_H +
          idx * (COND_ROW_H + COND_ROW_GAP) +
          COND_ROW_H / 2
        return (
          <div
            key={out.id}
            style={{ position: "absolute", right: -10, top: top - 10 }}
          >
            <ConnectorHandle
              isTarget={false}
              connected={connectedHandles.has(out.id)}
              onClick={(e) => onPortClick?.(e, out.id)}
              onMouseDown={(e) => onPortMouseDown?.(e, out.id)}
              color={out.id === "true" ? "emerald" : "rose"}
            />
          </div>
        )
      })}
    </div>
  )
}
