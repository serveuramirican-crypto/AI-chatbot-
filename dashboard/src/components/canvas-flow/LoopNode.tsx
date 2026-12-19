"use client"

import React from "react"
import { Repeat } from "lucide-react"
import ConnectorHandle from "./ConnectorHandle"
import type { LoopNodeData } from "@/types/graphNode"

export const LOOP_NODE_WIDTH = 268
export const LOOP_NODE_HEADER_H = 38
export const LOOP_NODE_BODY_H = 58
export const LOOP_ROW_H = 32
export const LOOP_ROW_GAP = 4
export const LOOP_PADDING_BOTTOM = 8

interface LoopNodeProps {
  data: LoopNodeData
  isActive: boolean
  onClick: (e: React.MouseEvent) => void
  onPortMouseDown?: (e: React.MouseEvent, handleId?: string) => void
  onPortClick?: (e: React.MouseEvent, handleId?: string) => void
  connectedHandles?: Set<string>
  hasIncoming?: boolean
}

export default function LoopNode({
  data,
  isActive,
  onClick,
  onPortMouseDown,
  onPortClick,
  connectedHandles = new Set(),
  hasIncoming = false,
}: LoopNodeProps) {
  const maxIter = data.config?.maxIterations ?? 3
  const maxSec = Math.round((data.config?.maxDurationMs ?? 30000) / 1000)
  const stopVar = data.config?.stopVariable

  const outputs: { id: "loop" | "done"; label: string; dotClass: string; badgeClass: string }[] = [
    {
      id: "loop",
      label: "LOOP · Body",
      dotClass: "bg-indigo-500",
      badgeClass: "text-indigo-700 bg-indigo-50 border-indigo-200",
    },
    {
      id: "done",
      label: "DONE · Stop Criteria",
      dotClass: "bg-emerald-500",
      badgeClass: "text-emerald-700 bg-emerald-50 border-emerald-200",
    },
  ]

  return (
    <div className="relative flex items-start select-none group">
      <ConnectorHandle
        isTarget={true}
        connected={hasIncoming}
        onClick={onPortClick ?? ((e) => e.preventDefault())}
        onMouseDown={onPortMouseDown ?? ((e) => e.preventDefault())}
        color="violet"
      />

      <div
        onClick={onClick}
        style={{ width: LOOP_NODE_WIDTH }}
        className={`
          rounded-2xl bg-white shadow-[0_10px_25px_-5px_rgba(0,0,0,0.1),0_8px_10px_-6px_rgba(0,0,0,0.05)]
          border transition-all duration-200 cursor-pointer overflow-hidden
          hover:shadow-[0_16px_32px_-6px_rgba(0,0,0,0.15)]
          ${isActive ? "border-indigo-500 ring-4 ring-indigo-500/20 shadow-[0_0_25px_rgba(99,102,241,0.25)]" : "border-slate-200/90 hover:border-slate-300"}
        `}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-indigo-50/70 via-indigo-50/30 to-white px-3.5"
          style={{ height: LOOP_NODE_HEADER_H }}
        >
          <div className="flex items-center gap-2">
            <div className="flex h-5 w-5 items-center justify-center rounded-md bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 shadow-xs">
              <Repeat className="h-3 w-3" />
            </div>
            <span className="text-xs font-bold text-slate-800 tracking-tight truncate max-w-[140px]">
              {data.label || "Bounded Loop"}
            </span>
          </div>
          <span className="text-[10px] font-semibold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
            Max {maxIter}x
          </span>
        </div>

        {/* Body */}
        <div className="px-3 flex items-center" style={{ height: LOOP_NODE_BODY_H }}>
          <div className="w-full rounded-xl bg-slate-50/90 border border-slate-100/90 px-2.5 py-1.5 space-y-0.5">
            <p className="text-[11px] font-semibold text-slate-700 truncate">
              Stop: {maxIter} runs · {maxSec}s timeout
            </p>
            <p className="text-[10px] font-mono text-slate-500 truncate">
              {stopVar ? `Until ${stopVar} ${data.config?.stopOperator || "equals"} ${data.config?.stopValue || ""}` : `Counter: {{${data.config?.counterVariable || "loop_iteration"}}}`}
            </p>
          </div>
        </div>

        {/* Output rows */}
        <div className="px-2.5 space-y-1" style={{ paddingBottom: LOOP_PADDING_BOTTOM }}>
          {outputs.map((out) => (
            <div
              key={out.id}
              style={{ height: LOOP_ROW_H }}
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
          LOOP_NODE_HEADER_H +
          LOOP_NODE_BODY_H +
          idx * (LOOP_ROW_H + LOOP_ROW_GAP) +
          LOOP_ROW_H / 2
        return (
          <div key={out.id} style={{ position: "absolute", right: -10, top: top - 10 }}>
            <ConnectorHandle
              isTarget={false}
              connected={connectedHandles.has(out.id)}
              onClick={(e) => onPortClick?.(e, out.id)}
              onMouseDown={(e) => onPortMouseDown?.(e, out.id)}
              color={out.id === "loop" ? "violet" : "emerald"}
            />
          </div>
        )
      })}
    </div>
  )
}
