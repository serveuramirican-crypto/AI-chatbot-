"use client"

import { useCallback, useEffect, useState } from "react"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  Plug,
  RefreshCw,
  ShoppingBag,
  Trash2,
  AlertTriangle,
} from "lucide-react"

interface ShopifyStatus {
  configured: boolean
  shopDomain: string
  themeId: string
  connected: boolean
  source: "env" | "cookie" | "none"
  shopInfo: { name: string; domain: string; myshopify_domain: string } | null
  themeInfo: { id: number; name: string; role: string } | null
  widgetInstalled: boolean
  error: string | null
}

const DEFAULT_PROJECT_ID = "uxihntppwtdhuxoiyfnx"

export function ShopifyConnector() {
  const [status, setStatus] = useState<ShopifyStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<{
    type: "success" | "error"
    text: string
  } | null>(null)
  const [host, setHost] = useState("")
  const [manualToken, setManualToken] = useState("")

  const loadStatus = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/shopify/status", { cache: "no-store" })
      const data = (await res.json()) as ShopifyStatus
      setStatus(data)
    } catch {
      setMessage({ type: "error", text: "Failed to check Shopify status." })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (typeof window !== "undefined") {
      setHost(window.location.origin)
      const params = new URLSearchParams(window.location.search)
      const shopifyParam = params.get("shopify")
      if (shopifyParam === "connected") {
        setMessage({
          type: "success",
          text: "Shopify store connected successfully.",
        })
      } else if (shopifyParam === "error") {
        const reason = params.get("reason") || "unknown_error"
        setMessage({
          type: "error",
          text: `Shopify OAuth failed (${reason}).`,
        })
      }
    }
    loadStatus()
  }, [loadStatus])

  const handleClientCredentialsConnect = async () => {
    setBusy("credentials")
    setMessage(null)
    try {
      const res = await fetch("/api/shopify/connect-direct", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ useClientCredentials: true }),
      })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) {
        setMessage({
          type: "error",
          text: data.error || "Could not connect with client credentials.",
        })
      } else {
        setMessage({
          type: "success",
          text: "Connected to Shopify using app credentials.",
        })
        await loadStatus()
      }
    } catch {
      setMessage({ type: "error", text: "Network error while connecting." })
    } finally {
      setBusy(null)
    }
  }

  const handleManualTokenConnect = async () => {
    if (!manualToken.trim()) return
    setBusy("token")
    setMessage(null)
    try {
      const res = await fetch("/api/shopify/connect-direct", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessToken: manualToken.trim() }),
      })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) {
        setMessage({
          type: "error",
          text: data.error || "Invalid Shopify Admin API token.",
        })
      } else {
        setManualToken("")
        setMessage({ type: "success", text: "Shopify token verified & saved." })
        await loadStatus()
      }
    } catch {
      setMessage({ type: "error", text: "Network error while verifying token." })
    } finally {
      setBusy(null)
    }
  }

  const handleInstallWidget = async () => {
    setBusy("install")
    setMessage(null)
    try {
      const res = await fetch("/api/shopify/install-widget", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          host,
          projectId: DEFAULT_PROJECT_ID,
          themeId: status?.themeId,
        }),
      })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) {
        setMessage({
          type: "error",
          text: data.error || "Failed to install widget on Shopify theme.",
        })
      } else {
        setMessage({
          type: "success",
          text: "Chatbot widget installed in layout/theme.liquid!",
        })
        await loadStatus()
      }
    } catch {
      setMessage({ type: "error", text: "Network error installing widget." })
    } finally {
      setBusy(null)
    }
  }

  const handleRemoveWidget = async () => {
    setBusy("remove")
    setMessage(null)
    try {
      const res = await fetch(
        `/api/shopify/install-widget?themeId=${encodeURIComponent(status?.themeId || "")}`,
        { method: "DELETE" }
      )
      const data = (await res.json()) as { error?: string }
      if (!res.ok) {
        setMessage({
          type: "error",
          text: data.error || "Failed to remove widget from theme.",
        })
      } else {
        setMessage({
          type: "success",
          text: "Chatbot widget removed from Shopify theme.",
        })
        await loadStatus()
      }
    } catch {
      setMessage({ type: "error", text: "Network error removing widget." })
    } finally {
      setBusy(null)
    }
  }

  const handleDisconnect = async () => {
    setBusy("disconnect")
    setMessage(null)
    try {
      await fetch("/api/shopify/status", { method: "DELETE" })
      await loadStatus()
    } finally {
      setBusy(null)
    }
  }

  const isLocalhost =
    host.includes("localhost") ||
    host.includes("127.0.0.1") ||
    host.startsWith("http://")

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-emerald-600" />
            <div>
              <CardTitle>Shopify Store Integration</CardTitle>
              <CardDescription>
                Connect your Shopify Partner app and inject the chatbot widget directly into your theme.
              </CardDescription>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={loadStatus}
            disabled={loading || busy !== null}
          >
            <RefreshCw className={`h-4 w-4 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {message && (
          <div
            className={`rounded-lg border px-4 py-3 text-sm ${
              message.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-800"
            }`}
          >
            {message.text}
          </div>
        )}

        <div className="grid gap-3 rounded-lg border bg-muted/30 p-4 text-sm sm:grid-cols-3">
          <div>
            <div className="text-xs text-muted-foreground">Shop Domain</div>
            <div className="font-medium mt-0.5">
              {status?.shopDomain || "Not configured"}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Theme ID</div>
            <div className="font-medium mt-0.5">
              {status?.themeId || "Not set"}
              {status?.themeInfo ? ` (${status.themeInfo.name})` : ""}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Status</div>
            <div className="mt-0.5 flex items-center gap-1.5 font-medium">
              {status?.connected ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>
                    Connected
                    {status.widgetInstalled ? " • Widget Installed" : ""}
                  </span>
                </>
              ) : (
                <span className="text-amber-600">Not Connected</span>
              )}
            </div>
          </div>
        </div>

        {!status?.connected ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3">
              <Button
                onClick={() => {
                  window.location.href = "/api/shopify/auth"
                }}
                disabled={!status?.configured || busy !== null}
              >
                <Plug className="h-4 w-4 mr-2" />
                Connect via Shopify OAuth
              </Button>

              <Button
                variant="secondary"
                onClick={handleClientCredentialsConnect}
                disabled={!status?.configured || busy !== null}
              >
                {busy === "credentials" && (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                )}
                Connect with Client Credentials
              </Button>
            </div>

            <div className="rounded-lg border bg-slate-50 p-3 text-xs text-slate-600 space-y-1">
              <p className="font-medium text-slate-800">
                Shopify Partner Dashboard Redirect URL:
              </p>
              <code className="block break-all rounded bg-white px-2 py-1 border">
                {host ? `${host}/api/shopify/callback` : "/api/shopify/callback"}
              </code>
              <p>
                Make sure this URL is added under{" "}
                <strong>App setup → Allowed redirection URL(s)</strong> in your
                Shopify Partner Dashboard.
              </p>
            </div>

            <div className="space-y-2 pt-2 border-t">
              <Label htmlFor="shopify-manual-token" className="text-xs">
                Or paste a Shopify Admin API Access Token (<code>shpat_...</code>)
              </Label>
              <div className="flex gap-2">
                <Input
                  id="shopify-manual-token"
                  type="password"
                  placeholder="shpat_xxxxxxxxxxxxxxxxxxxxxxxx"
                  value={manualToken}
                  onChange={(e) => setManualToken(e.target.value)}
                />
                <Button
                  variant="outline"
                  onClick={handleManualTokenConnect}
                  disabled={!manualToken.trim() || busy !== null}
                >
                  {busy === "token" && (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  )}
                  Verify & Save
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="chatbot-public-host">
                Public Chatbot Host URL (loaded by Shopify storefront)
              </Label>
              <Input
                id="chatbot-public-host"
                value={host}
                onChange={(e) => setHost(e.target.value)}
                placeholder="https://your-dashboard.vercel.app"
              />
              {isLocalhost && (
                <p className="flex items-center gap-1.5 text-xs text-amber-600">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Shopify storefronts use HTTPS and cannot load scripts from{" "}
                  <code>http://localhost</code>. Deploy to Vercel or use an HTTPS
                  tunnel (e.g. ngrok) and paste that URL above.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button
                onClick={handleInstallWidget}
                disabled={!host.trim() || busy !== null}
              >
                {busy === "install" && (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                )}
                {status.widgetInstalled
                  ? "Update Chatbot on Shopify Theme"
                  : "Install Chatbot on Shopify Theme"}
              </Button>

              {status.widgetInstalled && (
                <Button
                  variant="outline"
                  onClick={handleRemoveWidget}
                  disabled={busy !== null}
                >
                  {busy === "remove" ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4 mr-2" />
                  )}
                  Remove from Theme
                </Button>
              )}

              <a
                href={`https://${status.shopDomain}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground ml-auto"
              >
                Open Storefront
                <ExternalLink className="h-3.5 w-3.5" />
              </a>

              {status.source === "cookie" && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleDisconnect}
                  disabled={busy !== null}
                >
                  Disconnect
                </Button>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
