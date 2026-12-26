"use client"

import { useState, useEffect } from "react"
import { supabase } from "@/lib/supabase"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Plus,
  Loader2,
  Package,
  Pencil,
  RefreshCw,
  Search,
  ExternalLink,
  Trash2,
  Copy,
  Check,
} from "lucide-react"

type ShopifyProductRow = {
  id: string
  shopify_product_id: string | null
  name: string
  description: string | null
  category: string | null
  price: number | null
  link: string | null
  image_url: string | null
  size: string | null
  color: string | null
  status: string | null
  shop_domain: string | null
  created_at: string
}

interface ParsedVariant {
  title: string
  price: string
  stock: string
  variantId: string
}

function parseVariantsFromDescription(description: string | null): ParsedVariant[] {
  if (!description) return []
  const marker = "[Shopify Variants]"
  const idx = description.indexOf(marker)
  if (idx === -1) return []
  const lines = description
    .slice(idx + marker.length)
    .trim()
    .split("\n")
    .filter((l) => l.trim().startsWith("•"))

  const out: ParsedVariant[] = []
  for (const line of lines) {
    const clean = line.replace(/^•\s*/, "").trim()
    const parts = clean.split("|").map((s) => s.trim())
    const title = parts[0] || "Default"
    const price = parts[1] || ""
    const stock = parts[2] || ""
    const idMatch = clean.match(/variant_id:(\d+)/)
    out.push({
      title,
      price,
      stock,
      variantId: idMatch ? idMatch[1] : "",
    })
  }
  return out
}

function parseStockSummary(description: string | null): string {
  if (!description) return "In stock"
  const marker = "[Shopify Variants]"
  const idx = description.indexOf(marker)
  if (idx === -1) return "In stock"
  const lines = description
    .slice(idx + marker.length)
    .trim()
    .split("\n")
    .filter((l) => l.trim().startsWith("•"))
  if (lines.length === 0) return "In stock"

  let total = 0
  let hasCounts = false
  for (const l of lines) {
    const m = l.match(/(\d+)\s+in stock/i)
    if (m) {
      total += Number(m[1])
      hasCounts = true
    }
  }
  const countLabel = hasCounts ? `${total} in stock` : "In stock"
  return lines.length > 1 ? `${countLabel} for ${lines.length} variants` : countLabel
}

export function DataSources() {
  const [products, setProducts] = useState<ShopifyProductRow[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "draft">("all")
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  const [syncingShopify, setSyncingShopify] = useState(false)
  const [syncMessage, setSyncMessage] = useState<string | null>(null)
  const [syncNeedsReconnect, setSyncNeedsReconnect] = useState(false)
  const [copiedVariantId, setCopiedVariantId] = useState<string | null>(null)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [productName, setProductName] = useState("")
  const [shopifyProductId, setShopifyProductId] = useState("")
  const [productDescription, setProductDescription] = useState("")
  const [productCategory, setProductCategory] = useState("")
  const [productPrice, setProductPrice] = useState("")
  const [productLink, setProductLink] = useState("")
  const [productImage, setProductImage] = useState("")
  const [productSize, setProductSize] = useState("")
  const [productColor, setProductColor] = useState("")
  const [productError, setProductError] = useState("")

  useEffect(() => {
    fetchProducts()

    // 1. Real-time Supabase listener (instant updates from Shopify webhooks)
    const channel = supabase
      .channel("kb-products-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "products" },
        () => {
          void fetchProducts(true)
        }
      )
      .subscribe()

    // 2. Silent background sync from Shopify on mount, focus, and every 30s
    let syncingBg = false
    const runSilentSync = async () => {
      if (syncingBg) return
      syncingBg = true
      try {
        const res = await fetch("/api/shopify/sync-products", { method: "POST" })
        if (res.ok) {
          await fetchProducts(true)
        }
      } catch {
        // ignore silent background sync errors
      } finally {
        syncingBg = false
      }
    }

    void runSilentSync()
    const interval = setInterval(runSilentSync, 30_000)
    const onFocus = () => void runSilentSync()
    window.addEventListener("focus", onFocus)

    return () => {
      clearInterval(interval)
      window.removeEventListener("focus", onFocus)
      void supabase.removeChannel(channel)
    }
  }, [])

  async function fetchProducts(silent = false) {
    if (!silent) setLoading(true)
    const { data } = await supabase
      .from("products")
      .select("*")
      .not("shop_domain", "is", null)
      .order("created_at", { ascending: false })

    setProducts((data as ShopifyProductRow[]) || [])
    if (!silent) setLoading(false)
  }

  async function handleSyncShopify() {
    setSyncingShopify(true)
    setSyncMessage(null)
    setSyncNeedsReconnect(false)
    try {
      const res = await fetch("/api/shopify/sync-products", { method: "POST" })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        setSyncMessage(data.error || "Failed to sync Shopify products.")
        setSyncNeedsReconnect(Boolean(data.needsReconnect))
      } else {
        setSyncMessage(`Synced ${data.syncedCount} product(s) from ${data.shopDomain}.`)
        await fetchProducts()
      }
    } catch (err: any) {
      setSyncMessage(err?.message || "Network error syncing Shopify.")
    } finally {
      setSyncingShopify(false)
    }
  }

  function openNewDialog() {
    setEditingId(null)
    setProductName("")
    setShopifyProductId("")
    setProductDescription("")
    setProductCategory("")
    setProductPrice("")
    setProductLink("")
    setProductImage("")
    setProductSize("")
    setProductColor("")
    setProductError("")
    setDialogOpen(true)
  }

  function openEditDialog(p: ShopifyProductRow) {
    setEditingId(p.id)
    setProductName(p.name || "")
    setShopifyProductId(p.shopify_product_id || "")
    setProductDescription(p.description || "")
    setProductCategory(p.category || "")
    setProductPrice(p.price !== null ? String(p.price) : "")
    setProductLink(p.link || "")
    setProductImage(p.image_url || "")
    setProductSize(p.size || "")
    setProductColor(p.color || "")
    setProductError("")
    setDialogOpen(true)
  }

  async function handleSaveProduct() {
    if (!productName.trim() || !productPrice.trim()) {
      setProductError("Product Name and Price are required.")
      return
    }
    const parsedPrice = parseFloat(productPrice)
    if (isNaN(parsedPrice) || parsedPrice < 0) {
      setProductError("Please enter a valid positive number for Price.")
      return
    }
    setSaving(true)
    const shopDomain = products[0]?.shop_domain || "manual-shopify"
    const payload = {
      name: productName.trim(),
      shopify_product_id: shopifyProductId.trim() || null,
      description: productDescription,
      category: productCategory || "Shopify",
      price: parsedPrice,
      link: productLink,
      image_url: productImage,
      size: productSize,
      color: productColor,
      shop_domain: shopDomain,
      status: "active",
    }

    if (editingId) {
      await supabase.from("products").update(payload).eq("id", editingId)
    } else {
      await supabase.from("products").insert([payload])
    }

    setSaving(false)
    setDialogOpen(false)
    await fetchProducts()
  }

  async function handleDeleteProduct(id: string) {
    await supabase.from("products").delete().eq("id", id)
    setProducts((prev) => prev.filter((p) => p.id !== id))
  }

  const filtered = products.filter((p) => {
    const matchesStatus =
      statusFilter === "all" || (p.status || "active").toLowerCase() === statusFilter
    const q = search.trim().toLowerCase()
    const matchesSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      (p.shopify_product_id || "").toLowerCase().includes(q) ||
      (p.description || "").toLowerCase().includes(q) ||
      (p.category || "").toLowerCase().includes(q) ||
      (p.shop_domain || "").toLowerCase().includes(q)
    return matchesStatus && matchesSearch
  })

  const activeCount = products.filter((p) => (p.status || "active") === "active").length
  const storeName = products[0]?.shop_domain || "Shopify Store"

  return (
    <div className="space-y-4">
      {/* Shopify-style Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Package className="h-5 w-5 text-zinc-700" />
          <h2 className="text-lg font-semibold text-zinc-900">Products</h2>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={syncingShopify}
            onClick={handleSyncShopify}
            className="gap-2 bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-50 text-xs h-8"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingShopify ? "animate-spin" : ""}`} />
            {syncingShopify ? "Syncing..." : "Sync from Shopify"}
          </Button>
          <Button
            type="button"
            onClick={openNewDialog}
            className="gap-1.5 bg-[#18181B] text-white hover:bg-zinc-800 text-xs h-8 px-3"
          >
            <Plus className="h-3.5 w-3.5" />
            Add product
          </Button>
        </div>
      </div>

      {/* Sync Banner */}
      {syncMessage && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs text-blue-800">
          <span>{syncMessage}</span>
          {syncNeedsReconnect && (
            <a
              href="/script-generator"
              className="rounded bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
            >
              Reconnect Shopify
            </a>
          )}
        </div>
      )}

      {/* Shopify Summary Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 rounded-xl border border-zinc-200 bg-white shadow-xs">
        <div className="px-4 py-3">
          <div className="text-[11px] font-medium text-zinc-500">Synced products</div>
          <div className="mt-0.5 text-sm font-semibold text-zinc-900">
            {products.length}
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-[11px] font-medium text-zinc-500">Active products</div>
          <div className="mt-0.5 text-sm font-semibold text-zinc-900">{activeCount}</div>
        </div>
        <div className="px-4 py-3">
          <div className="text-[11px] font-medium text-zinc-500">Connected store</div>
          <div className="mt-0.5 text-sm font-semibold text-zinc-900 truncate">
            {storeName}
          </div>
        </div>
      </div>

      {/* Shopify Table Card */}
      <div className="rounded-xl border border-zinc-200 bg-white shadow-xs overflow-hidden">
        {/* Filter & Search Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-3 py-2.5">
          <div className="flex items-center gap-1">
            {(["all", "active", "draft"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition ${
                  statusFilter === tab
                    ? "bg-zinc-100 text-zinc-900"
                    : "text-zinc-500 hover:bg-zinc-50 hover:text-zinc-800"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 w-full sm:w-64">
            <Search className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search and filter"
              className="w-full bg-transparent text-xs text-zinc-800 placeholder:text-zinc-400 focus:outline-none"
            />
          </div>
        </div>

        {/* Table */}
        {loading ? (
          <div className="p-10 text-center text-xs text-zinc-500">
            Loading Shopify products...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-xs text-zinc-500">
              No Shopify products in Knowledge Base yet.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleSyncShopify}
              className="text-xs"
            >
              Sync from Shopify now
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/70 text-[11px] font-medium text-zinc-500">
                  <th className="w-9 px-3 py-2.5">
                    <input
                      type="checkbox"
                      checked={
                        filtered.length > 0 && selectedIds.size === filtered.length
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedIds(new Set(filtered.map((p) => p.id)))
                        } else {
                          setSelectedIds(new Set())
                        }
                      }}
                      className="rounded border-zinc-300"
                    />
                  </th>
                  <th className="px-3 py-2.5">Product</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Product ID</th>
                  <th className="px-3 py-2.5">Variants &amp; Variant IDs</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Inventory</th>
                  <th className="px-3 py-2.5">Category</th>
                  <th className="px-3 py-2.5">Price</th>
                  <th className="px-3 py-2.5">Vendor</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-xs">
                {filtered.map((p) => {
                  const isActive = (p.status || "active").toLowerCase() === "active"
                  const stockLabel = parseStockSummary(p.description)
                  const variants = parseVariantsFromDescription(p.description)
                  const isSelected = selectedIds.has(p.id)
                  return (
                    <tr
                      key={p.id}
                      className={`hover:bg-zinc-50/80 transition ${
                        isSelected ? "bg-blue-50/30" : ""
                      }`}
                    >
                      <td className="px-3 py-2.5">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {
                            setSelectedIds((prev) => {
                              const next = new Set(prev)
                              if (next.has(p.id)) next.delete(p.id)
                              else next.add(p.id)
                              return next
                            })
                          }}
                          className="rounded border-zinc-300"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-3">
                          {p.image_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={p.image_url}
                              alt={p.name}
                              className="h-9 w-9 rounded-lg border border-zinc-200 object-cover shrink-0 bg-zinc-50"
                            />
                          ) : (
                            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-400 shrink-0">
                              <Package className="h-4 w-4" />
                            </div>
                          )}
                          <span className="font-medium text-zinc-900">{p.name}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-zinc-600 whitespace-nowrap">
                        {p.shopify_product_id || "—"}
                      </td>
                      <td className="px-3 py-2.5">
                        {variants.length === 0 ? (
                          <span className="text-zinc-400">—</span>
                        ) : (
                          <div className="flex flex-col gap-1 max-w-[300px]">
                            {variants.map((v, idx) => (
                              <div
                                key={`${v.variantId || v.title}_${idx}`}
                                className="flex items-center justify-between gap-1.5 rounded-md border border-zinc-200/80 bg-zinc-50 px-2 py-0.5 text-[11px]"
                              >
                                <span className="truncate font-medium text-zinc-800" title={v.title}>
                                  {v.title}
                                </span>
                                <div className="flex items-center gap-1 shrink-0">
                                  {v.stock && (
                                    <span className="rounded bg-emerald-50 border border-emerald-200/70 px-1.5 py-0.2 text-[10px] font-medium text-emerald-700">
                                      {v.stock}
                                    </span>
                                  )}
                                  {v.variantId && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard?.writeText(v.variantId)
                                        setCopiedVariantId(v.variantId)
                                        setTimeout(() => setCopiedVariantId(null), 1500)
                                      }}
                                      title="Copy Shopify Variant ID"
                                      className="inline-flex items-center gap-1 rounded bg-white border border-zinc-200 px-1.5 py-0.2 font-mono text-[10px] text-zinc-600 hover:border-blue-400 hover:text-blue-600"
                                    >
                                      <span>{v.variantId}</span>
                                      {copiedVariantId === v.variantId ? (
                                        <Check className="h-2.5 w-2.5 text-emerald-600" />
                                      ) : (
                                        <Copy className="h-2.5 w-2.5 text-zinc-400" />
                                      )}
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            isActive
                              ? "bg-[#DCFCE7] text-[#166534]"
                              : "bg-zinc-100 text-zinc-600"
                          }`}
                        >
                          {isActive ? "Active" : p.status || "Draft"}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-zinc-600">{stockLabel}</td>
                      <td className="px-3 py-2.5 text-zinc-600">
                        {p.category || "—"}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-zinc-800">
                        {p.price !== null ? `${p.price}` : "—"}
                      </td>
                      <td className="px-3 py-2.5 text-zinc-500">
                        {p.shop_domain || "Shopify"}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          {p.link && (
                            <a
                              href={p.link}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Open in store"
                              className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditDialog(p)}
                            title="Edit product"
                            className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(p.id)}
                            title="Delete product"
                            className="rounded p-1 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Product Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Product" : "Add Product"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {productError && (
              <div className="text-xs font-medium text-red-600 bg-red-50 p-2 rounded border border-red-200">
                {productError}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Product Name *</Label>
                <Input
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="e.g. Energie Drink"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Shopify Product ID</Label>
                <Input
                  value={shopifyProductId}
                  onChange={(e) => setShopifyProductId(e.target.value)}
                  placeholder="e.g. 9876543210"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Input
                  value={productCategory}
                  onChange={(e) => setProductCategory(e.target.value)}
                  placeholder="e.g. Energy Drinks"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Price *</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={productPrice}
                  onChange={(e) => setProductPrice(e.target.value)}
                  placeholder="29.99"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Sizes / Options</Label>
                <Input
                  value={productSize}
                  onChange={(e) => setProductSize(e.target.value)}
                  placeholder="S, M, L"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Colors</Label>
                <Input
                  value={productColor}
                  onChange={(e) => setProductColor(e.target.value)}
                  placeholder="Red, Blue"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Description &amp; Variants</Label>
              <Textarea
                rows={4}
                value={productDescription}
                onChange={(e) => setProductDescription(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Product Link</Label>
                <Input
                  value={productLink}
                  onChange={(e) => setProductLink(e.target.value)}
                  placeholder="https://..."
                />
              </div>
              <div className="space-y-1.5">
                <Label>Image URL</Label>
                <Input
                  value={productImage}
                  onChange={(e) => setProductImage(e.target.value)}
                  placeholder="https://..."
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveProduct} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
