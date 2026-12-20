import { supabase } from "@/lib/supabase"
import type { VfEdge, VfNode, VfStickyNote, VfWorkflow, VfWorkflowMeta } from "@/types/voiceflow"

export const VF_ID_PREFIX = "vf_"
const LS_VF_LIST_KEY = "vf_version_workflows_list"
const LS_VF_PREFIX = "vf_version_wf_"

export function generateVfWorkflowId(): string {
  return `${VF_ID_PREFIX}${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

export function createDefaultStartNode(pos = { x: 180, y: 240 }): VfNode {
  return {
    id: "start",
    type: "start",
    label: "Start",
    position: pos,
    data: {
      triggerDescription: "",
      events: [],
    },
  }
}

interface StoredPayload {
  nodes: VfNode[]
  notes?: VfStickyNote[]
  published_at?: string | null
}

function encodeNodesPayload(nodes: VfNode[], notes: VfStickyNote[] = []): unknown[] {
  // Store notes as a special metadata entry or directly if array; keep backward-compatible array
  if (notes.length === 0) return nodes
  return [...nodes, { id: "__vf_notes__", type: "__meta__", notes }]
}

function decodeNodesPayload(rawNodes: unknown[]): { nodes: VfNode[]; notes: VfStickyNote[] } {
  const arr = Array.isArray(rawNodes) ? rawNodes : []
  const notesEntry = arr.find((item: any) => item?.id === "__vf_notes__" && item?.type === "__meta__") as
    | { notes?: VfStickyNote[] }
    | undefined
  const nodes = arr.filter((item: any) => item?.id !== "__vf_notes__") as VfNode[]
  return {
    nodes,
    notes: Array.isArray(notesEntry?.notes) ? notesEntry.notes : [],
  }
}

function getLocalList(): VfWorkflowMeta[] {
  if (typeof window === "undefined") return []
  try {
    const raw = localStorage.getItem(LS_VF_LIST_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveLocalWorkflow(wf: VfWorkflow, publishedAt?: string | null): void {
  if (typeof window === "undefined") return
  try {
    localStorage.setItem(`${LS_VF_PREFIX}${wf.id}`, JSON.stringify(wf))
    const current = getLocalList().filter((item) => item.id !== wf.id)
    const meta: VfWorkflowMeta = {
      id: wf.id,
      name: wf.name,
      updated_at: wf.updated_at,
      published_at: publishedAt ?? undefined,
    }
    localStorage.setItem(LS_VF_LIST_KEY, JSON.stringify([meta, ...current]))
  } catch (err) {
    console.warn("[vfWorkflowStore] localStorage write failed:", err)
  }
}

function getLocalWorkflow(id: string): VfWorkflow | null {
  if (typeof window === "undefined") return null
  try {
    const raw = localStorage.getItem(`${LS_VF_PREFIX}${id}`)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function removeLocalWorkflow(id: string): void {
  if (typeof window === "undefined") return
  try {
    localStorage.removeItem(`${LS_VF_PREFIX}${id}`)
    const filtered = getLocalList().filter((w) => w.id !== id)
    localStorage.setItem(LS_VF_LIST_KEY, JSON.stringify(filtered))
  } catch {}
}

/** List all Voiceflow Version workflows (drafts) from Supabase + local cache. */
export async function listVfWorkflows(): Promise<VfWorkflowMeta[]> {
  try {
    const { data, error } = await supabase
      .from("workflows")
      .select("id, name, updated_at")
      .like("id", `${VF_ID_PREFIX}%`)
      .order("updated_at", { ascending: false })

    if (error) {
      console.warn("[vfWorkflowStore] listVfWorkflows fallback to local:", error.message)
      return getLocalList()
    }

    const rows = data ?? []
    const publishedMap = new Map<string, string>()
    for (const r of rows) {
      if (r.id.endsWith("_published")) {
        const baseId = r.id.replace(/_published$/, "")
        publishedMap.set(baseId, r.updated_at)
      }
    }

    const drafts: VfWorkflowMeta[] = rows
      .filter((r) => !r.id.endsWith("_published") && r.id !== VF_ACTIVE_WIDGET_ID)
      .map((r) => ({
        id: r.id,
        name: r.name || "Untitled workflow",
        updated_at: r.updated_at,
        isPublished: publishedMap.has(r.id),
        published_at: publishedMap.get(r.id) ?? null,
      }))

    const remoteIds = new Set(drafts.map((d) => d.id))
    const localOnly = getLocalList().filter((l) => !remoteIds.has(l.id))
    const merged = [...drafts, ...localOnly].sort(
      (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
    )

    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(LS_VF_LIST_KEY, JSON.stringify(merged))
      } catch {}
    }

    return merged
  } catch (err) {
    console.warn("[vfWorkflowStore] listVfWorkflows error:", err)
    return getLocalList()
  }
}

/** Load a Voiceflow Version workflow by ID. */
export async function loadVfWorkflow(id: string): Promise<VfWorkflow | null> {
  try {
    const { data, error } = await supabase
      .from("workflows")
      .select("*")
      .eq("id", id)
      .maybeSingle()

    if (!error && data) {
      const { nodes, notes } = decodeNodesPayload(data.nodes)
      const startNodePos = data.start_node_pos ?? { x: 180, y: 240 }
      const hasStart = nodes.some((n) => n.id === "start" || n.type === "start")
      const normalizedNodes = hasStart ? nodes : [createDefaultStartNode(startNodePos), ...nodes]

      const wf: VfWorkflow = {
        id: data.id,
        name: data.name || "Untitled workflow",
        nodes: normalizedNodes,
        edges: Array.isArray(data.edges) ? (data.edges as VfEdge[]) : [],
        notes,
        startNodePos,
        updated_at: data.updated_at,
      }
      saveLocalWorkflow(wf)
      return wf
    }
  } catch (err) {
    console.warn("[vfWorkflowStore] loadVfWorkflow error:", err)
  }

  return getLocalWorkflow(id)
}

/** Load the published snapshot of a Voiceflow Version workflow if it exists. */
export async function loadPublishedVfWorkflow(id: string): Promise<VfWorkflow | null> {
  const baseId = id.replace(/(_published)+$/, "")
  return loadVfWorkflow(`${baseId}_published`)
}

/** Create a new Voiceflow Version workflow. */
export async function createVfWorkflow(
  name = "Untitled workflow",
  initial?: Partial<Pick<VfWorkflow, "nodes" | "edges" | "notes" | "startNodePos">>
): Promise<VfWorkflow> {
  const id = generateVfWorkflowId()
  const now = new Date().toISOString()
  const startNodePos = initial?.startNodePos ?? { x: 180, y: 240 }
  const nodes = initial?.nodes && initial.nodes.length > 0 ? initial.nodes : [createDefaultStartNode(startNodePos)]
  const edges = initial?.edges ?? []
  const notes = initial?.notes ?? []

  const wf: VfWorkflow = {
    id,
    name,
    nodes,
    edges,
    notes,
    startNodePos,
    updated_at: now,
  }

  saveLocalWorkflow(wf)

  try {
    const { error } = await supabase.from("workflows").insert({
      id,
      name,
      nodes: encodeNodesPayload(nodes, notes),
      edges,
      start_node_pos: startNodePos,
      updated_at: now,
    })
    if (error) {
      console.error("[vfWorkflowStore] createVfWorkflow error:", error.message)
    }
  } catch (err) {
    console.error("[vfWorkflowStore] createVfWorkflow catch:", err)
  }

  return wf
}

/** Save full workflow state to Supabase + localStorage. */
export async function saveVfWorkflow(wf: VfWorkflow): Promise<boolean> {
  const now = new Date().toISOString()
  const startNode = wf.nodes.find((n) => n.id === "start" || n.type === "start")
  const startNodePos = startNode?.position ?? wf.startNodePos
  const updated: VfWorkflow = { ...wf, startNodePos, updated_at: now }

  saveLocalWorkflow(updated)

  try {
    const { error } = await supabase.from("workflows").upsert(
      {
        id: updated.id,
        name: updated.name,
        nodes: encodeNodesPayload(updated.nodes, updated.notes ?? []),
        edges: updated.edges,
        start_node_pos: startNodePos,
        updated_at: now,
      },
      { onConflict: "id" }
    )
    if (error) {
      console.error("[vfWorkflowStore] saveVfWorkflow error:", error.message)
      return false
    }
    return true
  } catch (err) {
    console.error("[vfWorkflowStore] saveVfWorkflow catch:", err)
    return false
  }
}

/** Rename a workflow. */
export async function renameVfWorkflow(id: string, name: string): Promise<boolean> {
  const now = new Date().toISOString()
  const local = getLocalWorkflow(id)
  if (local) {
    saveLocalWorkflow({ ...local, name, updated_at: now })
  }
  try {
    const { error } = await supabase
      .from("workflows")
      .update({ name, updated_at: now })
      .eq("id", id)
    if (error) {
      console.error("[vfWorkflowStore] renameVfWorkflow error:", error.message)
      return false
    }
    return true
  } catch {
    return false
  }
}

/** Duplicate a workflow. */
export async function duplicateVfWorkflow(id: string): Promise<VfWorkflow | null> {
  const src = await loadVfWorkflow(id)
  if (!src) return null
  return createVfWorkflow(`${src.name} (Copy)`, {
    nodes: JSON.parse(JSON.stringify(src.nodes)),
    edges: JSON.parse(JSON.stringify(src.edges)),
    notes: JSON.parse(JSON.stringify(src.notes ?? [])),
    startNodePos: { ...src.startNodePos },
  })
}

/** Delete a workflow and its published copy. */
export async function deleteVfWorkflow(id: string): Promise<void> {
  const baseId = id.replace(/(_published)+$/, "")
  removeLocalWorkflow(baseId)
  try {
    await supabase.from("workflows").delete().in("id", [baseId, `${baseId}_published`])
  } catch (err) {
    console.error("[vfWorkflowStore] deleteVfWorkflow catch:", err)
  }
}

export const VF_ACTIVE_WIDGET_ID = "vf_active_widget"
export const DEFAULT_VF_WIDGET_LOGO =
  "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcT4RD_DytxD0n9zOA7C9RtWh0eGxLjJSQyKoyxXCvD2Vw&s=10"

/** Publish a workflow snapshot to `${id}_published` and point the live Shopify widget to it. */
export async function publishVfWorkflow(
  wf: VfWorkflow,
  logoUrl: string = DEFAULT_VF_WIDGET_LOGO
): Promise<{ ok: boolean; publishedAt?: string; error?: string }> {
  const saved = await saveVfWorkflow(wf)
  if (!saved) {
    return { ok: false, error: "Failed to save draft before publishing." }
  }
  const baseId = wf.id.replace(/(_published)+$/, "")
  const publishedId = `${baseId}_published`
  const now = new Date().toISOString()

  try {
    const { error } = await supabase.from("workflows").upsert(
      {
        id: publishedId,
        name: wf.name,
        nodes: encodeNodesPayload(wf.nodes, wf.notes ?? []),
        edges: wf.edges,
        start_node_pos: wf.startNodePos,
        updated_at: now,
      },
      { onConflict: "id" }
    )
    if (error) {
      return { ok: false, error: error.message }
    }

    // Update live widget pointer so the Shopify storefront widget immediately uses this published workflow
    await supabase.from("workflows").upsert(
      {
        id: VF_ACTIVE_WIDGET_ID,
        name: wf.name,
        nodes: [{ activeWorkflowId: publishedId, logoUrl }],
        edges: [],
        start_node_pos: { x: 0, y: 0 },
        updated_at: now,
      },
      { onConflict: "id" }
    )

    return { ok: true, publishedAt: now }
  } catch (err: any) {
    return { ok: false, error: err?.message ?? "Unknown publish error" }
  }
}
