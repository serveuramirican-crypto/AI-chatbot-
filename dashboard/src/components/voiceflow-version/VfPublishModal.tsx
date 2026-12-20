"use client"

import React, { useEffect, useState } from "react"
import { X, CheckCircle2, AlertTriangle, Rocket, Loader2, Globe } from "lucide-react"
import type { VfWorkflow } from "@/types/voiceflow"
import { validateVfWorkflow } from "@/lib/voiceflow/vfEngine"
import {
  DEFAULT_VF_WIDGET_LOGO,
  loadPublishedVfWorkflow,
  publishVfWorkflow,
} from "@/lib/voiceflow/vfWorkflowStore"

interface VfPublishModalProps {
  workflow: VfWorkflow
  onClose: () => void
  onPublished: (publishedAt: string) => void
}

export default function VfPublishModal({
  workflow,
  onClose,
  onPublished,
}: VfPublishModalProps) {
  const [publishedSnapshot, setPublishedSnapshot] = useState<VfWorkflow | null>(null)
  const [loadingSnapshot, setLoadingSnapshot] = useState(true)
  const [publishing, setPublishing] = useState(false)
  const [deployToShopify, setDeployToShopify] = useState(true)
  const [logoUrl, setLogoUrl] = useState(DEFAULT_VF_WIDGET_LOGO)
  const [error, setError] = useState<string | null>(null)
  const [deployNote, setDeployNote] = useState<string | null>(null)

  const validation = validateVfWorkflow(workflow.nodes, workflow.edges)

  useEffect(() => {
    loadPublishedVfWorkflow(workflow.id)
      .then((snap) => setPublishedSnapshot(snap))
      .finally(() => setLoadingSnapshot(false))
  }, [workflow.id])

  const handlePublish = async () => {
    if (!validation.valid) return
    setPublishing(true)
    setError(null)
    setDeployNote(null)

    const res = await publishVfWorkflow(workflow, logoUrl.trim() || DEFAULT_VF_WIDGET_LOGO)
    if (!res.ok) {
      setPublishing(false)
      setError(res.error || "Publish failed")
      return
    }

    if (deployToShopify && typeof window !== "undefined") {
      try {
        const installRes = await fetch("/api/shopify/install-widget", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            host: window.location.origin,
          }),
        })
        const installJson = await installRes.json().catch(() => ({}))
        if (!installRes.ok) {
          // Non-fatal: the live widget pointer in Supabase is already updated;
          // if theme.liquid already has the snippet, the store updates immediately.
          setDeployNote(
            installJson.error ||
              "Published to Supabase widget. Ensure the widget snippet is installed on your Shopify theme."
          )
        }
      } catch {}
    }

    setPublishing(false)
    onPublished(res.publishedAt || new Date().toISOString())
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-zinc-200 overflow-hidden">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Rocket className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm font-semibold text-zinc-900">
              Publish &ldquo;{workflow.name}&rdquo;
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Validation status */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-zinc-700">Pre-publish checks</div>
            {validation.errors.length === 0 ? (
              <div className="flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>Workflow graph is valid and ready to publish.</span>
              </div>
            ) : (
              <div className="space-y-1 rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                {validation.errors.map((err, i) => (
                  <div key={i} className="flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{err}</span>
                  </div>
                ))}
              </div>
            )}

            {validation.warnings.length > 0 && (
              <div className="space-y-1 rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
                {validation.warnings.map((w, i) => (
                  <div key={i} className="flex items-start gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Shopify Widget Deployment */}
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 space-y-2.5 text-xs">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="flex items-center gap-1.5 font-semibold text-zinc-800">
                <Globe className="h-3.5 w-3.5 text-emerald-600" />
                Deploy to Shopify Store Widget (Bottom-Right)
              </span>
              <input
                type="checkbox"
                checked={deployToShopify}
                onChange={(e) => setDeployToShopify(e.target.checked)}
                className="rounded border-zinc-300 text-emerald-600"
              />
            </label>

            <div className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={logoUrl || DEFAULT_VF_WIDGET_LOGO}
                alt="Widget Logo"
                className="h-9 w-9 rounded-full object-cover border border-zinc-200 bg-white shrink-0"
              />
              <input
                type="url"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="Widget logo image URL"
                className="flex-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] text-zinc-800"
              />
            </div>
          </div>

          {/* Draft vs Published comparison */}
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 space-y-2 text-xs">
            <div className="font-semibold text-zinc-700">Version summary</div>
            <div className="flex justify-between text-zinc-600">
              <span>Current Draft:</span>
              <span className="font-medium text-zinc-900">
                {workflow.nodes.length} node(s), {workflow.edges.length} connection(s)
              </span>
            </div>
            <div className="flex justify-between text-zinc-600">
              <span>Published Version:</span>
              {loadingSnapshot ? (
                <span className="text-zinc-400">Checking...</span>
              ) : publishedSnapshot ? (
                <span className="font-medium text-emerald-700">
                  {publishedSnapshot.nodes.length} node(s) ·{" "}
                  {new Date(publishedSnapshot.updated_at).toLocaleString()}
                </span>
              ) : (
                <span className="text-zinc-400">Not published yet</span>
              )}
            </div>
          </div>

          {deployNote && (
            <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
              {deployNote}
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!validation.valid || publishing}
            onClick={handlePublish}
            className="flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#15803D] disabled:opacity-50 transition"
          >
            {publishing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Publish &amp; Update Store
          </button>
        </div>
      </div>
    </div>
  )
}
