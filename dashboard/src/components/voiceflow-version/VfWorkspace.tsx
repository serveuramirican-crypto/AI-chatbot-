"use client"

import React, { useState, useEffect, useRef, useCallback } from "react"
import {
  Play,
  ChevronDown,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Hand,
  MousePointer,
  StickyNote,
  Save,
  Loader2,
  Check,
  AlertTriangle,
  Menu,
  ExternalLink,
  Plus,
} from "lucide-react"
import Link from "next/link"
import { createWorkflowVariable } from "@/lib/setStore"
import type {
  VfEdge,
  VfNode,
  VfNodeType,
  VfPlaybook,
  VfStickyNote,
  VfWorkflow,
  VfWorkflowMeta,
} from "@/types/voiceflow"
import {
  createBlankPlaybook,
  listVfPlaybooks,
  saveVfPlaybook,
} from "@/lib/voiceflow/vfPlaybookStore"
import {
  createDefaultStartNode,
  createVfWorkflow,
  deleteVfWorkflow,
  duplicateVfWorkflow,
  listVfWorkflows,
  loadPublishedVfWorkflow,
  loadVfWorkflow,
  renameVfWorkflow,
  saveVfWorkflow,
} from "@/lib/voiceflow/vfWorkflowStore"
import { getOutputPortPos } from "./VfCanvasNode"
import VfSidebar, { type VfNavSection } from "./VfSidebar"
import VfNodeLibrary from "./VfNodeLibrary"
import VfCanvasNode from "./VfCanvasNode"
import VfCanvasEdges from "./VfCanvasEdges"
import VfConfigPanel from "./VfConfigPanel"
import VfRunDrawer from "./VfRunDrawer"
import VfPublishModal from "./VfPublishModal"
import VfConnectorMenu from "./VfConnectorMenu"
import VfPlaybookModal from "./VfPlaybookModal"
import { DataSources } from "@/components/knowledge-base/DataSources"
import { supabase } from "@/lib/supabase"

const DEFAULT_LABELS: Record<VfNodeType, string> = {
  start: "Start",
  message: "Message",
  cards: "Card",
  carousel: "Carousel",
  buttons: "Buttons",
  listen: "Listen",
  playbook: "Playbook",
  crew: "Crew",
  api: "API tool",
  function: "Function tool",
  integration: "Integration tool",
  mcp: "MCP tool",
  add_to_cart: "Add to Cart",
  set: "Set",
  condition: "Condition",
  operator: "Operator",
  code: "Code",
  workflow: "Workflow",
  handoff: "Handoff",
  end: "End",
}

function createNewNode(type: VfNodeType, position: { x: number; y: number }): VfNode {
  const id = `${type}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
  const base: VfNode = {
    id,
    type,
    label: DEFAULT_LABELS[type] ?? "Step",
    position,
    data: {},
  }
  switch (type) {
    case "message":
      base.data = { messageMode: "scripted", text: "", variants: [], waitForUserInput: false }
      break
    case "cards":
      base.data = {
        cards: [
          {
            id: `card_${id}`,
            title: "Untitled card",
            description: "",
            imageUrl: "",
            imageSourceType: "upload",
            buttons: [],
          },
        ],
      }
      break
    case "carousel":
      base.data = {
        cards: [
          {
            id: `card_${id}`,
            title: "Untitled card",
            description: "",
            imageUrl: "",
            imageSourceType: "upload",
            buttons: [],
          },
        ],
      }
      break
    case "buttons":
      base.data = { buttons: [{ id: `btn_${id}`, label: "Option 1" }], listenForOtherTriggers: true }
      break
    case "listen":
      base.data = { saveVariable: "last_utterance", listenForOtherTriggers: true }
      break
    case "api":
      base.data = { apiMethod: "GET", apiUrl: "", apiHeaders: [], apiResponseVariable: "api_response" }
      break
    case "add_to_cart":
      base.data = {
        cartProductQuery: "{{last_utterance}}",
        cartSize: "{{selected_size}}",
        cartColor: "{{selected_color}}",
        cartVariantQuery: "",
        cartQuantity: "1",
        cartConfirmationPrompt: "Shall I confirm adding this to your cart?",
      }
      break
    case "set":
      base.data = { assignments: [] }
      break
    case "condition":
      base.data = { paths: [] }
      break
    case "code":
      base.data = { code: "", codePaths: [], failurePathEnabled: true }
      break
    case "end":
      base.data = { endMessageEnabled: false, endMessage: "" }
      break
  }
  return base
}

export default function VfWorkspace() {
  const [activeSection, setActiveSection] = useState<VfNavSection>("workflows")
  const [isWorkflowsPanelOpen, setIsWorkflowsPanelOpen] = useState(true)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  // Workflows list & active workflow
  const [workflows, setWorkflows] = useState<VfWorkflowMeta[]>([])
  const [activeWorkflow, setActiveWorkflow] = useState<VfWorkflow | null>(null)
  const activeWorkflowRef = useRef<VfWorkflow | null>(null)
  activeWorkflowRef.current = activeWorkflow
  const [playbooks, setPlaybooks] = useState<VfPlaybook[]>([])
  const [editingPlaybook, setEditingPlaybook] = useState<{
    pb: VfPlaybook
    targetNodeId?: string
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "dirty" | "error">("saved")

  // Available variables from Supabase `workflow_variables`
  const [availableVariables, setAvailableVariables] = useState<string[]>([
    "last_utterance",
    "selected_product",
    "selected_size",
    "selected_color",
    "quantity",
    "customer_name",
    "product_price",
    "greeting",
  ])
  const [newVariableName, setNewVariableName] = useState("")
  const [creatingVariable, setCreatingVariable] = useState(false)

  const handleCreateVariable = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = newVariableName.trim().replace(/^\{+|\}+$/g, "").replace(/[^a-zA-Z0-9_]/g, "_")
    if (!clean) return
    if (availableVariables.includes(clean)) {
      showToast(`Variable {${clean}} already exists`)
      return
    }
    setCreatingVariable(true)
    const created = await createWorkflowVariable(clean, "string")
    setCreatingVariable(false)
    setAvailableVariables((prev) => (prev.includes(clean) ? prev : [...prev, clean]))
    setNewVariableName("")
    if (created) {
      showToast(`Created variable {${created.name}}`)
    } else {
      showToast(`Added variable {${clean}} locally`)
    }
  }

  // Canvas viewport & tools
  const [pan, setPan] = useState({ x: 80, y: 40 })
  const [zoom, setZoom] = useState(1)
  const [toolMode, setToolMode] = useState<"select" | "pan">("select")
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [selectedSubStep, setSelectedSubStep] = useState<
    "listen" | "topMessage" | "bottomMessage" | null
  >(null)
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null)
  const [mergeTargetNodeId, setMergeTargetNodeId] = useState<string | null>(null)
  const [mergeZone, setMergeZone] = useState<"top" | "bottom" | null>(null)
  const mergeTargetRef = useRef<{ nodeId: string; zone: "top" | "bottom" | null } | null>(null)

  const setMergeTarget = useCallback(
    (nodeId: string | null, zone: "top" | "bottom" | null = null) => {
      mergeTargetRef.current = nodeId ? { nodeId, zone } : null
      setMergeTargetNodeId(nodeId)
      setMergeZone(zone)
    },
    []
  )

  // Right drawers / modals
  const [isRunOpen, setIsRunOpen] = useState(false)
  const [isPublishOpen, setIsPublishOpen] = useState(false)
  const [publishMenuOpen, setPublishMenuOpen] = useState(false)
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  // Dragging & connecting refs
  const canvasRef = useRef<HTMLDivElement>(null)
  const dragNodeRef = useRef<{
    nodeId: string
    startMouseX: number
    startMouseY: number
    origX: number
    origY: number
    pressedAt: number
    activated: boolean
  } | null>(null)
  const panDragRef = useRef<{
    startMouseX: number
    startMouseY: number
    origPanX: number
    origPanY: number
  } | null>(null)
  const [connecting, setConnecting] = useState<{
    sourceNodeId: string
    sourcePortId: string
    x1: number
    y1: number
    x2: number
    y2: number
  } | null>(null)
  const [connectorMenu, setConnectorMenu] = useState<{
    sourceNodeId: string
    sourcePortId: string
    x1: number
    y1: number
    x2: number
    y2: number
  } | null>(null)

  const justLoadedRef = useRef(false)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const showToast = (msg: string) => {
    setToastMsg(msg)
    setTimeout(() => setToastMsg(null), 2600)
  }

  // Bootstrap workflows & variables
  useEffect(() => {
    let cancelled = false
    async function init() {
      setLoading(true)
      const list = await listVfWorkflows()
      if (cancelled) return

      if (list.length === 0) {
        const created = await createVfWorkflow("Untitled workflow")
        if (cancelled) return
        setWorkflows([
          { id: created.id, name: created.name, updated_at: created.updated_at },
        ])
        justLoadedRef.current = true
        setActiveWorkflow(created)
      } else {
        setWorkflows(list)
        const first = await loadVfWorkflow(list[0].id)
        if (cancelled) return
        justLoadedRef.current = true
        setActiveWorkflow(
          first ?? {
            id: list[0].id,
            name: list[0].name,
            nodes: [createDefaultStartNode()],
            edges: [],
            notes: [],
            startNodePos: { x: 180, y: 240 },
            updated_at: list[0].updated_at,
          }
        )
      }

      // Fetch shared workflow_variables & Voiceflow playbooks from Supabase
      try {
        const [{ data }, pbList] = await Promise.all([
          supabase.from("workflow_variables").select("name"),
          listVfPlaybooks(),
        ])
        if (!cancelled) {
          setPlaybooks(pbList)
          if (data && data.length > 0) {
            setAvailableVariables((prev) =>
              Array.from(new Set([...prev, ...data.map((r: any) => r.name)]))
            )
          }
        }
      } catch {}

      if (!cancelled) {
        setLoading(false)
        setTimeout(() => {
          justLoadedRef.current = false
        }, 120)
      }
    }
    init()
    return () => {
      cancelled = true
    }
  }, [])

  // Debounced auto-save when activeWorkflow changes
  useEffect(() => {
    if (!activeWorkflow) return
    if (justLoadedRef.current) return

    setSaveStatus("dirty")
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(async () => {
      setSaveStatus("saving")
      const ok = await saveVfWorkflow(activeWorkflow)
      setSaveStatus(ok ? "saved" : "error")
      setWorkflows((prev) =>
        prev.map((w) =>
          w.id === activeWorkflow.id
            ? { ...w, name: activeWorkflow.name, updated_at: new Date().toISOString() }
            : w
        )
      )
    }, 700)

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    }
  }, [activeWorkflow])

  const handleManualSave = async () => {
    if (!activeWorkflow) return
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    setSaveStatus("saving")
    const ok = await saveVfWorkflow(activeWorkflow)
    setSaveStatus(ok ? "saved" : "error")
    showToast(ok ? "Workflow saved" : "Saved locally (Supabase sync failed)")
  }

  const handleSelectWorkflow = async (id: string) => {
    if (activeWorkflow?.id === id) return
    const loaded = await loadVfWorkflow(id)
    if (!loaded) return
    justLoadedRef.current = true
    setActiveWorkflow(loaded)
    setSelectedNodeId(null)
    setSelectedEdgeId(null)
    setIsRunOpen(false)
    setSaveStatus("saved")
    setTimeout(() => {
      justLoadedRef.current = false
    }, 120)
  }

  const handleCreateWorkflow = async () => {
    const created = await createVfWorkflow(`Workflow ${workflows.length + 1}`)
    setWorkflows((prev) => [
      { id: created.id, name: created.name, updated_at: created.updated_at },
      ...prev,
    ])
    justLoadedRef.current = true
    setActiveWorkflow(created)
    setSelectedNodeId(null)
    setSelectedEdgeId(null)
    setTimeout(() => {
      justLoadedRef.current = false
    }, 120)
  }

  const handleRenameWorkflow = async (id: string, name: string) => {
    await renameVfWorkflow(id, name)
    setWorkflows((prev) => prev.map((w) => (w.id === id ? { ...w, name } : w)))
    if (activeWorkflow?.id === id) {
      setActiveWorkflow((prev) => (prev ? { ...prev, name } : prev))
    }
  }

  const handleDuplicateWorkflow = async (id: string) => {
    const dup = await duplicateVfWorkflow(id)
    if (!dup) return
    setWorkflows((prev) => [
      { id: dup.id, name: dup.name, updated_at: dup.updated_at },
      ...prev,
    ])
    justLoadedRef.current = true
    setActiveWorkflow(dup)
    setTimeout(() => {
      justLoadedRef.current = false
    }, 120)
  }

  const handleDeleteWorkflow = async (id: string) => {
    await deleteVfWorkflow(id)
    const remaining = workflows.filter((w) => w.id !== id)
    if (remaining.length === 0) {
      const fresh = await createVfWorkflow("Untitled workflow")
      setWorkflows([{ id: fresh.id, name: fresh.name, updated_at: fresh.updated_at }])
      justLoadedRef.current = true
      setActiveWorkflow(fresh)
      setTimeout(() => {
        justLoadedRef.current = false
      }, 120)
    } else {
      setWorkflows(remaining)
      if (activeWorkflow?.id === id) {
        await handleSelectWorkflow(remaining[0].id)
      }
    }
  }

  // Screen <-> Canvas coordinate conversion
  const toCanvasCoords = useCallback(
    (clientX: number, clientY: number) => {
      const rect = canvasRef.current?.getBoundingClientRect()
      if (!rect) return { x: 200, y: 200 }
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      }
    },
    [pan, zoom]
  )

  const addNodeToCanvas = useCallback(
    (type: VfNodeType, pos?: { x: number; y: number }) => {
      if (!activeWorkflow) return
      const offset = (activeWorkflow.nodes.length % 6) * 32
      const targetPos = pos ?? {
        x: (280 - pan.x) / zoom + offset,
        y: (180 - pan.y) / zoom + offset,
      }
      const newNode = createNewNode(type, targetPos)
      setActiveWorkflow((prev) =>
        prev ? { ...prev, nodes: [...prev.nodes, newNode] } : prev
      )
      setSelectedNodeId(newNode.id)
      setSelectedEdgeId(null)
      setIsRunOpen(false)
    },
    [activeWorkflow, pan, zoom]
  )

  const findMergeTargetMessageNode = useCallback(
    (pos: { x: number; y: number }, excludeId?: string): VfNode | null => {
      if (!activeWorkflow) return null
      return (
        activeWorkflow.nodes.find((n) => {
          if (n.id === excludeId) return false
          if (n.type !== "message" || n.data?.attachedListen) return false
          return (
            pos.x >= n.position.x - 16 &&
            pos.x <= n.position.x + 256 &&
            pos.y >= n.position.y - 10 &&
            pos.y <= n.position.y + 115
          )
        }) ?? null
      )
    },
    [activeWorkflow]
  )

  const findMergeTargetCardNode = useCallback(
    (
      pos: { x: number; y: number },
      excludeId?: string
    ): { node: VfNode; zone: "top" | "bottom" } | null => {
      if (!activeWorkflow) return null
      for (const n of activeWorkflow.nodes) {
        if (n.id === excludeId) continue
        if (n.type !== "cards" && n.type !== "carousel") continue
        const cardsCount = Math.max(1, n.data?.cards?.length ?? 1)
        const approxH = 70 + cardsCount * 110
        if (
          pos.x >= n.position.x - 16 &&
          pos.x <= n.position.x + 272 &&
          pos.y >= n.position.y - 16 &&
          pos.y <= n.position.y + approxH
        ) {
          const midY = n.position.y + approxH / 2
          const desired: "top" | "bottom" = pos.y <= midY ? "top" : "bottom"
          if (desired === "top" && n.data?.topMessage && !n.data?.bottomMessage) {
            return { node: n, zone: "bottom" }
          }
          if (desired === "bottom" && n.data?.bottomMessage && !n.data?.topMessage) {
            return { node: n, zone: "top" }
          }
          if (desired === "top" && !n.data?.topMessage) return { node: n, zone: "top" }
          if (desired === "bottom" && !n.data?.bottomMessage) return { node: n, zone: "bottom" }
        }
      }
      return null
    },
    [activeWorkflow]
  )

  const handleDragOverCanvas = (e: React.DragEvent) => {
    e.preventDefault()
    if (e.dataTransfer.types.includes("application/vf-node-type")) {
      const pos = toCanvasCoords(e.clientX, e.clientY)
      const listenTarget = findMergeTargetMessageNode(pos)
      if (listenTarget) {
        setMergeTargetNodeId(listenTarget.id)
        setMergeZone(null)
        return
      }
      const cardTarget = findMergeTargetCardNode(pos)
      if (cardTarget) {
        setMergeTargetNodeId(cardTarget.node.id)
        setMergeZone(cardTarget.zone)
        return
      }
      setMergeTargetNodeId(null)
      setMergeZone(null)
    }
  }

  const handleDropOnCanvas = (e: React.DragEvent) => {
    e.preventDefault()
    setMergeTargetNodeId(null)
    setMergeZone(null)
    const nodeType = e.dataTransfer.getData("application/vf-node-type") as VfNodeType
    if (!nodeType) return
    const pos = toCanvasCoords(e.clientX, e.clientY)
    if (nodeType === "message") {
      const cardTarget = findMergeTargetCardNode(pos)
      if (cardTarget) {
        const key = cardTarget.zone === "top" ? "topMessage" : "bottomMessage"
        setActiveWorkflow((prev) =>
          prev
            ? {
                ...prev,
                nodes: prev.nodes.map((n) =>
                  n.id === cardTarget.node.id
                    ? {
                        ...n,
                        data: {
                          ...n.data,
                          [key]: { messageMode: "scripted", text: "", variants: [] },
                        },
                      }
                    : n
                ),
              }
            : prev
        )
        setSelectedNodeId(cardTarget.node.id)
        setSelectedSubStep(key)
        setSelectedEdgeId(null)
        setIsRunOpen(false)
        return
      }
    }
    if (nodeType === "listen") {
      const target = findMergeTargetMessageNode(pos)
      if (target) {
        setActiveWorkflow((prev) =>
          prev
            ? {
                ...prev,
                nodes: prev.nodes.map((n) =>
                  n.id === target.id
                    ? {
                        ...n,
                        data: {
                          ...n.data,
                          attachedListen: {
                            saveVariable: "last_utterance",
                            noReplyEnabled: false,
                            listenForOtherTriggers: true,
                          },
                        },
                      }
                    : n
                ),
              }
            : prev
        )
        setSelectedNodeId(target.id)
        setSelectedSubStep("listen")
        setSelectedEdgeId(null)
        setIsRunOpen(false)
        return
      }
    }
    setSelectedSubStep(null)
    addNodeToCanvas(nodeType, { x: pos.x - 110, y: pos.y - 20 })
  }

  const handleMouseDownNode = (e: React.MouseEvent, nodeId: string) => {
    if (e.button !== 0 || toolMode === "pan") return
    e.stopPropagation()
    const node = activeWorkflow?.nodes.find((n) => n.id === nodeId)
    if (!node) return
    dragNodeRef.current = {
      nodeId,
      startMouseX: e.clientX,
      startMouseY: e.clientY,
      origX: node.position.x,
      origY: node.position.y,
      pressedAt: Date.now(),
      activated: false,
    }
  }

  const handleMouseDownCanvas = (e: React.MouseEvent) => {
    if (e.button === 0 || e.button === 1) {
      setSelectedNodeId(null)
      setSelectedSubStep(null)
      setSelectedEdgeId(null)
      setConnectorMenu(null)
      panDragRef.current = {
        startMouseX: e.clientX,
        startMouseY: e.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
      }
    }
  }

  const handleStartConnect = (e: React.MouseEvent, nodeId: string, portId: string) => {
    const node = activeWorkflow?.nodes.find((n) => n.id === nodeId)
    if (!node) return
    const p = getOutputPortPos(node, portId)
    setConnecting({
      sourceNodeId: nodeId,
      sourcePortId: portId,
      x1: p.x,
      y1: p.y,
      x2: p.x,
      y2: p.y,
    })
  }

  const handleCompleteConnect = (targetNodeId: string) => {
    if (!connecting || !activeWorkflow) return
    if (connecting.sourceNodeId === targetNodeId) {
      setConnecting(null)
      return
    }
    const targetNode = activeWorkflow.nodes.find((n) => n.id === targetNodeId)
    if (!targetNode || targetNode.type === "start") {
      setConnecting(null)
      return
    }
    const newEdge: VfEdge = {
      id: `e_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      source: connecting.sourceNodeId,
      sourcePortId: connecting.sourcePortId,
      target: targetNodeId,
    }
    setActiveWorkflow((prev) => {
      if (!prev) return prev
      // Replace any existing edge from the exact same source+port
      const filtered = prev.edges.filter(
        (ed) =>
          !(ed.source === newEdge.source && ed.sourcePortId === newEdge.sourcePortId)
      )
      return { ...prev, edges: [...filtered, newEdge] }
    })
    setConnecting(null)
  }

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      // Never move nodes or pan if the primary mouse button is not actively held down
      if ((e.buttons & 1) === 0) {
        if (dragNodeRef.current || panDragRef.current) {
          dragNodeRef.current = null
          panDragRef.current = null
          setMergeTarget(null, null)
        }
        return
      }
      if (dragNodeRef.current) {
        const drag = dragNodeRef.current
        const screenDist = Math.hypot(
          e.clientX - drag.startMouseX,
          e.clientY - drag.startMouseY
        )
        if (!drag.activated) {
          const heldMs = Date.now() - drag.pressedAt
          // Require holding the mouse button (~180ms) or deliberate drag (>8px) before moving
          if (heldMs < 180 && screenDist < 8) return
          drag.activated = true
        }
        const { nodeId, startMouseX, startMouseY, origX, origY } = drag
        const dx = (e.clientX - startMouseX) / zoom
        const dy = (e.clientY - startMouseY) / zoom
        const newPos = { x: origX + dx, y: origY + dy }
        const curWf = activeWorkflowRef.current
        const dragged = curWf?.nodes.find((n) => n.id === nodeId)
        if (dragged?.type === "listen" && curWf) {
          const cursor = toCanvasCoords(e.clientX, e.clientY)
          const target = curWf.nodes.find((n) => {
            if (n.id === nodeId || n.type !== "message" || n.data?.attachedListen) return false
            const hitNodeCenter =
              newPos.x + 120 >= n.position.x - 16 &&
              newPos.x + 120 <= n.position.x + 256 &&
              newPos.y + 30 >= n.position.y - 10 &&
              newPos.y + 30 <= n.position.y + 115
            const hitCursor =
              cursor.x >= n.position.x - 16 &&
              cursor.x <= n.position.x + 256 &&
              cursor.y >= n.position.y - 10 &&
              cursor.y <= n.position.y + 115
            return hitNodeCenter || hitCursor
          })
          setMergeTarget(target ? target.id : null, null)
        } else if (dragged?.type === "message" && !dragged.data?.attachedListen && curWf) {
          const cursor = toCanvasCoords(e.clientX, e.clientY)
          const nodeCenter = { x: newPos.x + 120, y: newPos.y + 30 }
          const match = curWf.nodes.find((n) => {
            if (n.id === nodeId) return false
            if (n.type !== "cards" && n.type !== "carousel") return false
            const cardsCount = Math.max(1, n.data?.cards?.length ?? 1)
            const approxH = 90 + cardsCount * 120
            const inBox = (pt: { x: number; y: number }) =>
              pt.x >= n.position.x - 20 &&
              pt.x <= n.position.x + 276 &&
              pt.y >= n.position.y - 20 &&
              pt.y <= n.position.y + approxH
            return inBox(cursor) || inBox(nodeCenter)
          })
          if (match) {
            const cardsCount = Math.max(1, match.data?.cards?.length ?? 1)
            const midY = match.position.y + (90 + cardsCount * 120) / 2
            const refY = cursor.y >= match.position.y - 20 ? cursor.y : nodeCenter.y
            let zone: "top" | "bottom" | null = refY <= midY ? "top" : "bottom"
            if (zone === "top" && match.data?.topMessage) {
              zone = match.data?.bottomMessage ? null : "bottom"
            } else if (zone === "bottom" && match.data?.bottomMessage) {
              zone = match.data?.topMessage ? null : "top"
            }
            setMergeTarget(zone ? match.id : null, zone)
          } else {
            setMergeTarget(null, null)
          }
        }
        setActiveWorkflow((prev) => {
          if (!prev) return prev
          return {
            ...prev,
            nodes: prev.nodes.map((n) =>
              n.id === nodeId ? { ...n, position: newPos } : n
            ),
          }
        })
      } else if (panDragRef.current) {
        const { startMouseX, startMouseY, origPanX, origPanY } = panDragRef.current
        setPan({
          x: origPanX + (e.clientX - startMouseX),
          y: origPanY + (e.clientY - startMouseY),
        })
      } else if (connecting) {
        const pt = toCanvasCoords(e.clientX, e.clientY)
        setConnecting((prev) => (prev ? { ...prev, x2: pt.x, y2: pt.y } : null))
      }
    }

    const onUp = () => {
      const pendingMerge = mergeTargetRef.current
      if (dragNodeRef.current && pendingMerge) {
        const draggedId = dragNodeRef.current.nodeId
        const { nodeId: targetId, zone } = pendingMerge
        const draggedNode = activeWorkflowRef.current?.nodes.find((n) => n.id === draggedId)
        if (draggedNode?.type === "listen") {
          setActiveWorkflow((prev) => {
            if (!prev) return prev
            return {
              ...prev,
              nodes: prev.nodes
                .filter((n) => n.id !== draggedId)
                .map((n) =>
                  n.id === targetId
                    ? {
                        ...n,
                        data: {
                          ...n.data,
                          attachedListen: {
                            saveVariable: draggedNode.data?.saveVariable || "last_utterance",
                            noReplyEnabled: !!draggedNode.data?.noReplyEnabled,
                            listenForOtherTriggers:
                              draggedNode.data?.listenForOtherTriggers ?? true,
                          },
                        },
                      }
                    : n
                ),
              edges: prev.edges.map((ed) =>
                ed.source === draggedId ? { ...ed, source: targetId } : ed
              ),
            }
          })
          setSelectedNodeId(targetId)
          setSelectedSubStep("listen")
        } else if (draggedNode?.type === "message" && zone) {
          const key = zone === "top" ? "topMessage" : "bottomMessage"
          setActiveWorkflow((prev) => {
            if (!prev) return prev
            return {
              ...prev,
              nodes: prev.nodes
                .filter((n) => n.id !== draggedId)
                .map((n) =>
                  n.id === targetId
                    ? {
                        ...n,
                        data: {
                          ...n.data,
                          [key]: {
                            messageMode: draggedNode.data?.messageMode ?? "scripted",
                            text: draggedNode.data?.text || "",
                            variants: draggedNode.data?.variants ?? [],
                            promptText: draggedNode.data?.promptText || "",
                          },
                        },
                      }
                    : n
                ),
              edges: prev.edges
                .filter(
                  (ed) =>
                    ed.source !== draggedId &&
                    !(ed.source === targetId && ed.target === draggedId)
                )
                .map((ed) =>
                  ed.target === draggedId ? { ...ed, target: targetId } : ed
                ),
            }
          })
          setSelectedNodeId(targetId)
          setSelectedSubStep(key)
        }
      }
      setMergeTarget(null, null)
      dragNodeRef.current = null
      panDragRef.current = null
      if (connecting) {
        const dist = Math.hypot(connecting.x2 - connecting.x1, connecting.y2 - connecting.y1)
        if (dist > 24) {
          setConnectorMenu({ ...connecting })
        }
        setConnecting(null)
      }
    }

    window.addEventListener("mousemove", onMove)
    window.addEventListener("mouseup", onUp)
    window.addEventListener("blur", onUp)
    return () => {
      window.removeEventListener("mousemove", onMove)
      window.removeEventListener("mouseup", onUp)
      window.removeEventListener("blur", onUp)
    }
  }, [zoom, connecting, toCanvasCoords, setMergeTarget])

  // Keyboard shortcuts (Delete / Duplicate)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return
      if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedEdgeId) {
          setActiveWorkflow((prev) =>
            prev ? { ...prev, edges: prev.edges.filter((ed) => ed.id !== selectedEdgeId) } : prev
          )
          setSelectedEdgeId(null)
        } else if (selectedNodeId && selectedNodeId !== "start") {
          setActiveWorkflow((prev) =>
            prev
              ? {
                  ...prev,
                  nodes: prev.nodes.filter((n) => n.id !== selectedNodeId),
                  edges: prev.edges.filter(
                    (ed) => ed.source !== selectedNodeId && ed.target !== selectedNodeId
                  ),
                }
              : prev
          )
          setSelectedNodeId(null)
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [selectedEdgeId, selectedNodeId])

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
      e.preventDefault()
      const delta = e.deltaY > 0 ? -0.08 : 0.08
      setZoom((z) => Math.min(1.8, Math.max(0.4, Number((z + delta).toFixed(2)))))
    }
  }

  const handleAddStickyNote = () => {
    if (!activeWorkflow) return
    const note: VfStickyNote = {
      id: `note_${Date.now().toString(36)}`,
      text: "Add note...",
      position: { x: (300 - pan.x) / zoom, y: (160 - pan.y) / zoom },
      color: "yellow",
    }
    setActiveWorkflow((prev) =>
      prev ? { ...prev, notes: [...(prev.notes ?? []), note] } : prev
    )
  }

  const handleDuplicateNode = (nodeId: string) => {
    if (!activeWorkflow || nodeId === "start") return
    const src = activeWorkflow.nodes.find((n) => n.id === nodeId)
    if (!src) return
    const copy: VfNode = {
      ...JSON.parse(JSON.stringify(src)),
      id: `${src.type}_${Date.now().toString(36)}`,
      label: `${src.label} (Copy)`,
      position: { x: src.position.x + 36, y: src.position.y + 36 },
    }
    setActiveWorkflow((prev) =>
      prev ? { ...prev, nodes: [...prev.nodes, copy] } : prev
    )
    setSelectedNodeId(copy.id)
  }

  const handleDeleteNode = (nodeId: string) => {
    if (nodeId === "start") return
    setActiveWorkflow((prev) =>
      prev
        ? {
            ...prev,
            nodes: prev.nodes.filter((n) => n.id !== nodeId),
            edges: prev.edges.filter((ed) => ed.source !== nodeId && ed.target !== nodeId),
          }
        : prev
    )
    if (selectedNodeId === nodeId) setSelectedNodeId(null)
  }

  const handleDiscardChanges = async () => {
    if (!activeWorkflow) return
    const pub = await loadPublishedVfWorkflow(activeWorkflow.id)
    if (!pub) {
      showToast("No published version to revert to.")
      return
    }
    justLoadedRef.current = true
    setActiveWorkflow({ ...pub, id: activeWorkflow.id })
    showToast("Reverted draft to published version.")
    setTimeout(() => {
      justLoadedRef.current = false
    }, 120)
  }

  const handleRenamePlaybook = (playbookId: string, name: string) => {
    setPlaybooks((prev) => {
      const next = prev.map((p) => (p.id === playbookId ? { ...p, name } : p))
      const target = next.find((p) => p.id === playbookId)
      if (target) {
        void saveVfPlaybook(target)
      }
      return next
    })
  }

  const handleOpenPlaybookModal = (playbookId?: string, nodeId?: string) => {
    const existing = playbookId ? playbooks.find((p) => p.id === playbookId) : undefined
    const pb = existing ?? createBlankPlaybook()
    setEditingPlaybook({ pb, targetNodeId: nodeId })
  }

  const handlePlaybookSaved = (updated: VfPlaybook) => {
    setPlaybooks((prev) => {
      const exists = prev.some((p) => p.id === updated.id)
      return exists ? prev.map((p) => (p.id === updated.id ? updated : p)) : [updated, ...prev]
    })
    if (editingPlaybook?.targetNodeId) {
      const targetId = editingPlaybook.targetNodeId
      setActiveWorkflow((prev) =>
        prev
          ? {
              ...prev,
              nodes: prev.nodes.map((n) =>
                n.id === targetId && n.type === "playbook"
                  ? {
                      ...n,
                      data: {
                        ...n.data,
                        playbookId: updated.id,
                        exitConditions: updated.exitConditions.map((ec) => ({
                          id: ec.id,
                          label: ec.name?.trim() || ec.description,
                        })),
                      },
                    }
                  : n
              ),
            }
          : prev
      )
    }
  }

  const selectedNode = activeWorkflow?.nodes.find((n) => n.id === selectedNodeId) ?? null

  if (loading) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#F4F4F5] text-zinc-600">
        <Loader2 className="h-5 w-5 animate-spin mr-2" />
        <span className="text-sm font-medium">Loading Voiceflow Version...</span>
      </div>
    )
  }

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#F4F4F5]">
      {/* Mobile sidebar toggle */}
      <button
        type="button"
        onClick={() => setMobileNavOpen((o) => !o)}
        className="md:hidden fixed left-3 top-3 z-40 rounded-lg bg-[#1C1E21] p-2 text-white shadow-lg"
      >
        <Menu className="h-4 w-4" />
      </button>

      {/* Left Voiceflow Sidebar + Workflows Panel */}
      <div className={`${mobileNavOpen ? "flex fixed inset-y-0 left-0 z-30" : "hidden md:flex"}`}>
        <VfSidebar
          activeSection={activeSection}
          onSelectSection={(s) => {
            setActiveSection(s)
            setMobileNavOpen(false)
          }}
          workflows={workflows}
          activeWorkflowId={activeWorkflow?.id ?? null}
          onSelectWorkflow={handleSelectWorkflow}
          onCreateWorkflow={handleCreateWorkflow}
          onRenameWorkflow={handleRenameWorkflow}
          onDuplicateWorkflow={handleDuplicateWorkflow}
          onDeleteWorkflow={handleDeleteWorkflow}
          isWorkflowsPanelOpen={isWorkflowsPanelOpen}
          onToggleWorkflowsPanel={() => setIsWorkflowsPanelOpen((o) => !o)}
        />
      </div>

      {/* Main Content Area */}
      {activeSection !== "workflows" ? (
        <div className="flex-1 overflow-y-auto p-8 bg-white">
          <div className="max-w-3xl mx-auto space-y-4">
            <h1 className="text-xl font-bold text-zinc-900 capitalize">
              {activeSection.replace("_", " ")}
            </h1>
            {activeSection === "knowledge_base" ? (
              <div className="space-y-4">
                <p className="text-xs text-zinc-600">
                  Manage your Knowledge Base products &amp; documents. Click <strong>Sync from Shopify</strong> to pull all store products automatically.
                </p>
                <DataSources />
              </div>
            ) : activeSection === "variables" ? (
              <div className="rounded-xl border border-zinc-200 p-4 space-y-4">
                <form onSubmit={handleCreateVariable} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newVariableName}
                    onChange={(e) => setNewVariableName(e.target.value)}
                    placeholder="New variable name (e.g. selected_product)"
                    className="flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-800 placeholder:text-zinc-400 focus:border-blue-500 focus:outline-none font-mono"
                  />
                  <button
                    type="submit"
                    disabled={creatingVariable || !newVariableName.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E75F6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition"
                  >
                    {creatingVariable ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                    Create Variable
                  </button>
                </form>

                <p className="text-xs text-zinc-600">
                  Shared workflow variables from your Supabase <code>workflow_variables</code> table:
                </p>
                <div className="flex flex-wrap gap-2">
                  {availableVariables.map((v) => (
                    <span
                      key={v}
                      className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-mono text-zinc-800"
                    >
                      {`{${v}}`}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-5 space-y-3">
                <p className="text-xs text-zinc-600">
                  This section connects with your existing AI Chatbot workspace modules.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/knowledge-base"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                  >
                    Open Knowledge Base <ExternalLink className="h-3 w-3" />
                  </Link>
                  <Link
                    href="/chats"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                  >
                    Open Transcripts / Chats <ExternalLink className="h-3 w-3" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setActiveSection("workflows")}
                    className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                  >
                    Back to Workflows Canvas
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="relative flex-1 min-w-0 overflow-hidden">
          {/* Infinite Dot-Grid Canvas */}
          <div
            ref={canvasRef}
            onMouseDown={handleMouseDownCanvas}
            onDragOver={handleDragOverCanvas}
            onDragLeave={() => setMergeTargetNodeId(null)}
            onDrop={handleDropOnCanvas}
            onWheel={handleWheel}
            style={{
              backgroundColor: "#F4F4F5",
              backgroundImage: "radial-gradient(#D4D4D8 1.2px, transparent 1.2px)",
              backgroundSize: `${20 * zoom}px ${20 * zoom}px`,
              backgroundPosition: `${pan.x}px ${pan.y}px`,
            }}
            className={`relative h-full w-full overflow-hidden ${
              toolMode === "pan" ? "cursor-grab active:cursor-grabbing" : "cursor-default"
            }`}
          >
            {/* Transformed Graph Layer */}
            <div
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: "0 0",
              }}
              className="absolute inset-0"
            >
              <VfCanvasEdges
                nodes={activeWorkflow?.nodes ?? []}
                edges={activeWorkflow?.edges ?? []}
                selectedEdgeId={selectedEdgeId}
                onSelectEdge={(id) => {
                  setSelectedEdgeId(id)
                  setSelectedNodeId(null)
                }}
                onDeleteEdge={(id) => {
                  setActiveWorkflow((prev) =>
                    prev ? { ...prev, edges: prev.edges.filter((ed) => ed.id !== id) } : prev
                  )
                  setSelectedEdgeId(null)
                }}
                draftLine={connecting ?? connectorMenu}
              />

              {connectorMenu && activeWorkflow && (
                <VfConnectorMenu
                  position={{ x: connectorMenu.x2 + 6, y: connectorMenu.y2 - 12 }}
                  existingNodes={activeWorkflow.nodes}
                  sourceNodeId={connectorMenu.sourceNodeId}
                  onSelectNewNode={(nodeType) => {
                    const newNode = createNewNode(nodeType, {
                      x: connectorMenu.x2 + 12,
                      y: connectorMenu.y2 - 20,
                    })
                    const newEdge: VfEdge = {
                      id: `e_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
                      source: connectorMenu.sourceNodeId,
                      sourcePortId: connectorMenu.sourcePortId,
                      target: newNode.id,
                    }
                    setActiveWorkflow((prev) => {
                      if (!prev) return prev
                      const filteredEdges = prev.edges.filter(
                        (ed) =>
                          !(
                            ed.source === newEdge.source &&
                            ed.sourcePortId === newEdge.sourcePortId
                          )
                      )
                      return {
                        ...prev,
                        nodes: [...prev.nodes, newNode],
                        edges: [...filteredEdges, newEdge],
                      }
                    })
                    setSelectedNodeId(newNode.id)
                    setSelectedSubStep(null)
                    setIsRunOpen(false)
                    setConnectorMenu(null)
                  }}
                  onSelectExistingNode={(targetId) => {
                    const newEdge: VfEdge = {
                      id: `e_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
                      source: connectorMenu.sourceNodeId,
                      sourcePortId: connectorMenu.sourcePortId,
                      target: targetId,
                    }
                    setActiveWorkflow((prev) => {
                      if (!prev) return prev
                      const filteredEdges = prev.edges.filter(
                        (ed) =>
                          !(
                            ed.source === newEdge.source &&
                            ed.sourcePortId === newEdge.sourcePortId
                          )
                      )
                      return { ...prev, edges: [...filteredEdges, newEdge] }
                    })
                    setConnectorMenu(null)
                  }}
                  onClose={() => setConnectorMenu(null)}
                />
              )}

              {/* Sticky notes */}
              {(activeWorkflow?.notes ?? []).map((note) => (
                <div
                  key={note.id}
                  style={{ left: note.position.x, top: note.position.y }}
                  className="absolute w-44 rounded-lg bg-amber-100 border border-amber-300 p-2.5 shadow-sm"
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  <textarea
                    rows={3}
                    value={note.text}
                    onChange={(e) =>
                      setActiveWorkflow((prev) =>
                        prev
                          ? {
                              ...prev,
                              notes: (prev.notes ?? []).map((n) =>
                                n.id === note.id ? { ...n, text: e.target.value } : n
                              ),
                            }
                          : prev
                      )
                    }
                    className="w-full bg-transparent text-xs text-amber-950 focus:outline-none resize-none"
                  />
                </div>
              ))}

              {/* Nodes */}
              {(activeWorkflow?.nodes ?? []).map((node) => (
                <VfCanvasNode
                  key={node.id}
                  node={node}
                  isSelected={node.id === selectedNodeId}
                  selectedSubStep={node.id === selectedNodeId ? selectedSubStep : null}
                  isMergeTarget={node.id === mergeTargetNodeId}
                  mergeZone={node.id === mergeTargetNodeId ? mergeZone : null}
                  playbooks={playbooks}
                  onOpenPlaybookModal={handleOpenPlaybookModal}
                  onMouseDownNode={handleMouseDownNode}
                  onSelectNode={(id, subStep) => {
                    setSelectedNodeId(id)
                    setSelectedSubStep(subStep ?? null)
                    setSelectedEdgeId(null)
                    setIsRunOpen(false)
                  }}
                  onStartConnect={handleStartConnect}
                  onCompleteConnect={handleCompleteConnect}
                />
              ))}
            </div>

            {/* Floating Node Library Dock (Top-Left) */}
            <div className="absolute left-3 top-3 z-20">
              <VfNodeLibrary onAddNode={(type) => addNodeToCanvas(type)} />
            </div>

            {/* Floating Top-Right Controls (Save, Run, Publish) */}
            <div className="absolute right-4 top-3 z-20 flex items-center gap-2">
              <button
                type="button"
                onClick={handleManualSave}
                className="flex items-center gap-1.5 rounded-lg bg-white/95 border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 shadow-sm hover:bg-zinc-50 transition"
              >
                {saveStatus === "saving" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                ) : saveStatus === "error" ? (
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                ) : (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                )}
                <span>
                  {saveStatus === "saving"
                    ? "Saving..."
                    : saveStatus === "dirty"
                    ? "Save"
                    : "Saved"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedNodeId(null)
                  setIsRunOpen(true)
                }}
                className="flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#1D4ED8] transition"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Run</span>
              </button>

              <div className="relative flex items-center">
                <button
                  type="button"
                  onClick={() => setIsPublishOpen(true)}
                  className="rounded-l-lg bg-[#16A34A] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#15803D] transition"
                >
                  Publish
                </button>
                <button
                  type="button"
                  onClick={() => setPublishMenuOpen((o) => !o)}
                  className="rounded-r-lg border-l border-emerald-700 bg-[#16A34A] px-2 py-1.5 text-white shadow-sm hover:bg-[#15803D] transition"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>

                {publishMenuOpen && (
                  <div className="absolute right-0 top-10 z-30 w-48 rounded-xl border border-zinc-200 bg-white py-1 shadow-xl text-xs text-zinc-700">
                    <button
                      type="button"
                      onClick={() => {
                        setPublishMenuOpen(false)
                        setIsPublishOpen(true)
                      }}
                      className="block w-full px-3 py-2 text-left hover:bg-zinc-50 font-medium"
                    >
                      View pending changes
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPublishMenuOpen(false)
                        if (typeof window !== "undefined") {
                          navigator.clipboard?.writeText(window.location.href)
                          showToast("Prototype link copied")
                        }
                      }}
                      className="block w-full px-3 py-2 text-left hover:bg-zinc-50"
                    >
                      Copy prototype link
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPublishMenuOpen(false)
                        handleDiscardChanges()
                      }}
                      className="block w-full px-3 py-2 text-left text-red-600 hover:bg-red-50"
                    >
                      Discard changes
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom-Left Floating Toolbar */}
            <div className="absolute bottom-4 left-4 z-20 flex items-center gap-1 rounded-xl bg-white/95 border border-zinc-200 p-1 shadow-md">
              <button
                type="button"
                onClick={() => setToolMode("select")}
                title="Select tool"
                className={`rounded-lg p-1.5 transition ${
                  toolMode === "select" ? "bg-zinc-100 text-zinc-900" : "text-zinc-500 hover:text-zinc-800"
                }`}
              >
                <MousePointer className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setToolMode("pan")}
                title="Pan / Move canvas"
                className={`rounded-lg p-1.5 transition ${
                  toolMode === "pan" ? "bg-zinc-100 text-zinc-900" : "text-zinc-500 hover:text-zinc-800"
                }`}
              >
                <Hand className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleAddStickyNote}
                title="Add sticky note"
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 transition"
              >
                <StickyNote className="h-4 w-4" />
              </button>
              <div className="mx-1 h-4 w-px bg-zinc-200" />
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.1).toFixed(2))))}
                title="Zoom out"
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="px-1 text-[11px] font-medium text-zinc-600 w-10 text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.1).toFixed(2))))}
                title="Zoom in"
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoom(1)
                  setPan({ x: 80, y: 40 })
                }}
                title="Reset view"
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800"
              >
                <Maximize2 className="h-4 w-4" />
              </button>
            </div>

            {/* Toast Notification */}
            {toastMsg && (
              <div className="absolute bottom-4 right-4 z-30 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white shadow-lg">
                {toastMsg}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Right Drawer: Config Panel OR Run Drawer */}
      {isRunOpen && activeWorkflow ? (
        <VfRunDrawer
          workflowName={activeWorkflow.name}
          nodes={activeWorkflow.nodes}
          edges={activeWorkflow.edges}
          playbooks={playbooks}
          onClose={() => setIsRunOpen(false)}
        />
      ) : selectedNode && activeWorkflow ? (
        <VfConfigPanel
          node={selectedNode}
          selectedSubStep={selectedSubStep}
          onSelectSubStep={setSelectedSubStep}
          workflowName={activeWorkflow.name}
          onRenameWorkflow={(name) => handleRenameWorkflow(activeWorkflow.id, name)}
          availableVariables={availableVariables}
          workflows={workflows}
          playbooks={playbooks}
          currentWorkflowId={activeWorkflow.id}
          onUpdateNode={(nodeId, updater) =>
            setActiveWorkflow((prev) =>
              prev
                ? { ...prev, nodes: prev.nodes.map((n) => (n.id === nodeId ? updater(n) : n)) }
                : prev
            )
          }
          onDuplicateNode={handleDuplicateNode}
          onDeleteNode={handleDeleteNode}
          onClose={() => setSelectedNodeId(null)}
          onCreateSubWorkflow={handleCreateWorkflow}
          onOpenPlaybookModal={handleOpenPlaybookModal}
          onRenamePlaybook={handleRenamePlaybook}
        />
      ) : null}

      {/* Playbook Full Editor Modal */}
      {editingPlaybook && (
        <VfPlaybookModal
          playbook={editingPlaybook.pb}
          onSaved={handlePlaybookSaved}
          onClose={() => setEditingPlaybook(null)}
        />
      )}

      {/* Publish Modal */}
      {isPublishOpen && activeWorkflow && (
        <VfPublishModal
          workflow={activeWorkflow}
          onClose={() => setIsPublishOpen(false)}
          onPublished={(publishedAt) => {
            setWorkflows((prev) =>
              prev.map((w) =>
                w.id === activeWorkflow.id
                  ? { ...w, isPublished: true, published_at: publishedAt }
                  : w
              )
            )
            showToast("Workflow published successfully")
          }}
        />
      )}
    </div>
  )
}
