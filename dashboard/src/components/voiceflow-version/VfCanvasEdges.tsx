"use client"

import React from "react"
import type { VfEdge, VfNode } from "@/types/voiceflow"
import { getInputPortPos, getOutputPortPos } from "./VfCanvasNode"

interface VfCanvasEdgesProps {
  nodes: VfNode[]
  edges: VfEdge[]
  selectedEdgeId: string | null
  onSelectEdge: (edgeId: string | null) => void
  onDeleteEdge: (edgeId: string) => void
  draftLine?: { x1: number; y1: number; x2: number; y2: number } | null
}

function getBezier(x1: number, y1: number, x2: number, y2: number): string {
  const dx = Math.abs(x2 - x1)
  const offset = Math.min(Math.max(dx * 0.5, 60), 220)
  return `M ${x1} ${y1} C ${x1 + offset} ${y1}, ${x2 - offset} ${y2}, ${x2} ${y2}`
}

function getMidpoint(x1: number, y1: number, x2: number, y2: number) {
  return { x: (x1 + x2) / 2, y: (y1 + y2) / 2 }
}

export default function VfCanvasEdges({
  nodes,
  edges,
  selectedEdgeId,
  onSelectEdge,
  onDeleteEdge,
  draftLine,
}: VfCanvasEdgesProps) {
  const nodeMap = new Map<string, VfNode>()
  for (const n of nodes) nodeMap.set(n.id, n)

  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
      <defs>
        <marker
          id="vf-arrow"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#94a3b8" />
        </marker>
        <marker
          id="vf-arrow-active"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#3b82f6" />
        </marker>
      </defs>

      {edges.map((edge) => {
        const src = nodeMap.get(edge.source)
        const tgt = nodeMap.get(edge.target)
        if (!src || !tgt) return null
        const p1 = getOutputPortPos(src, edge.sourcePortId)
        const p2 = getInputPortPos(tgt)
        const d = getBezier(p1.x, p1.y, p2.x, p2.y)
        const mid = getMidpoint(p1.x, p1.y, p2.x, p2.y)
        const selected = edge.id === selectedEdgeId

        return (
          <g key={edge.id} className="pointer-events-auto">
            {/* Invisible wide hit-area */}
            <path
              d={d}
              fill="none"
              stroke="transparent"
              strokeWidth={14}
              className="cursor-pointer"
              onClick={(e) => {
                e.stopPropagation()
                onSelectEdge(edge.id)
              }}
            />
            <path
              d={d}
              fill="none"
              stroke={selected ? "#3b82f6" : "#94a3b8"}
              strokeWidth={selected ? 2.5 : 1.75}
              markerEnd={selected ? "url(#vf-arrow-active)" : "url(#vf-arrow)"}
            />
            {selected && (
              <g
                transform={`translate(${mid.x}, ${mid.y})`}
                onClick={(e) => {
                  e.stopPropagation()
                  onDeleteEdge(edge.id)
                }}
                className="cursor-pointer"
              >
                <circle r={10} fill="#ef4444" stroke="#ffffff" strokeWidth={1.5} />
                <path
                  d="M -3.5 -3.5 L 3.5 3.5 M 3.5 -3.5 L -3.5 3.5"
                  stroke="#ffffff"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                />
              </g>
            )}
          </g>
        )
      })}

      {draftLine && (
        <path
          d={getBezier(draftLine.x1, draftLine.y1, draftLine.x2, draftLine.y2)}
          fill="none"
          stroke="#3b82f6"
          strokeWidth={2}
          strokeDasharray="5 4"
        />
      )}
    </svg>
  )
}
