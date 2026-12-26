"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  LayoutDashboard,
  Database,
  MessageSquare,
  MessageCircle,
  Terminal,
  Users,
  Workflow,
  PanelLeftClose,
  PanelLeftOpen,
  Layout,
  Folder,
  FolderOpen,
  ChevronDown,
  ChevronRight,
  BarChart3,
  ShoppingBag,
  ShoppingCart,
  Headphones,
  Activity,
  Package,
  DollarSign,
  ShieldCheck,
  BookOpen,
  type LucideIcon,
} from "lucide-react"

interface NavItem {
  name: string
  href: string
  icon: LucideIcon
}

interface NavFolder {
  name: string
  items: NavItem[]
}

const navigation: NavItem[] = [
  { name: 'Overview', href: '/overview', icon: LayoutDashboard },
  { name: 'Client Tracking', href: '/client-tracking', icon: Users },
  { name: 'Chats V2', href: '/chats', icon: MessageCircle },
  { name: 'knowledge-base 101', href: '/knowledge-base', icon: Database },
  { name: 'Chat Playground', href: '/playground', icon: Terminal },
  { name: 'Canvas Flow', href: '/canvas-flow', icon: Workflow },
]

const folders: NavFolder[] = [
  {
    name: 'SYSEME V3',
    items: [
      { name: 'Voiceflow Version', href: '/voiceflow-version', icon: Layout },
    ],
  },
  {
    name: 'Analytics Systeme',
    items: [
      { name: 'Guide', href: '/analytics/guide', icon: BookOpen },
      { name: 'Overview', href: '/analytics/overview', icon: BarChart3 },
      { name: 'Sales Performance', href: '/analytics/sales', icon: ShoppingBag },
      { name: 'Cart & Checkout', href: '/analytics/cart-checkout', icon: ShoppingCart },
      { name: 'Customer Support', href: '/analytics/support', icon: Headphones },
      { name: 'Agent Activity', href: '/analytics/activity', icon: Activity },
      { name: 'Product Performance', href: '/analytics/products', icon: Package },
      { name: 'Cost & ROI', href: '/analytics/cost-roi', icon: DollarSign },
      { name: 'Quality & Reliability', href: '/analytics/quality', icon: ShieldCheck },
    ],
  },
]

export function Sidebar() {
  const pathname = usePathname()
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>({
    'SYSEME V3': true,
    'Analytics Systeme': true,
  })

  const toggleFolder = (folderName: string) => {
    if (isCollapsed) {
      setIsCollapsed(false)
      setOpenFolders((prev) => ({ ...prev, [folderName]: true }))
      return
    }
    setOpenFolders((prev) => ({ ...prev, [folderName]: !prev[folderName] }))
  }

  return (
    <div
      className={`flex h-full flex-col bg-gray-50 border-r border-gray-200 transition-all duration-300 ease-in-out ${isCollapsed ? 'w-16' : 'w-64'
        }`}
    >
      <div className={`flex h-16 shrink-0 items-center border-b border-gray-200 transition-all ${isCollapsed ? 'justify-center px-0' : 'px-6'}`}>
        <MessageSquare className={`text-blue-600 shrink-0 transition-all ${isCollapsed ? 'h-6 w-6' : 'h-8 w-8 mr-3'}`} />
        {!isCollapsed && <span className="text-xl font-bold text-gray-900 truncate">AI Chatbot</span>}
      </div>

      <div className="flex flex-1 flex-col overflow-y-auto overflow-x-hidden">
        <nav className={`flex-1 space-y-1 py-4 transition-all ${isCollapsed ? 'px-2' : 'px-4'}`}>
          {navigation.map((item) => {
            const isActive = pathname.startsWith(item.href)
            return (
              <Link
                key={item.name}
                href={item.href}
                title={isCollapsed ? item.name : undefined}
                className={`
                  group flex items-center py-2 text-sm font-medium rounded-md transition-all
                  ${isCollapsed ? 'justify-center px-0' : 'px-2'}
                  ${isActive
                    ? 'bg-blue-100 text-blue-700'
                    : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'}
                `}
              >
                <item.icon
                  className={`
                    h-5 w-5 shrink-0 transition-all
                    ${!isCollapsed && 'mr-3'}
                    ${isActive ? 'text-blue-700' : 'text-gray-400 group-hover:text-gray-500'}
                  `}
                  aria-hidden="true"
                />
                {!isCollapsed && <span className="truncate">{item.name}</span>}
              </Link>
            )
          })}

          {folders.map((folder) => {
            const isOpen = !!openFolders[folder.name]
            const hasActiveChild = folder.items.some((item) =>
              pathname.startsWith(item.href)
            )
            const FolderIcon = isOpen && !isCollapsed ? FolderOpen : Folder

            return (
              <div key={folder.name} className="space-y-1">
                <button
                  type="button"
                  onClick={() => toggleFolder(folder.name)}
                  title={isCollapsed ? folder.name : undefined}
                  aria-expanded={isOpen}
                  className={`
                    group flex w-full items-center py-2 text-sm font-medium rounded-md transition-all
                    ${isCollapsed ? 'justify-center px-0' : 'px-2 justify-between'}
                    ${isCollapsed && hasActiveChild
                      ? 'bg-blue-100 text-blue-700'
                      : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'}
                  `}
                >
                  <span className="flex items-center min-w-0">
                    <FolderIcon
                      className={`
                        h-5 w-5 shrink-0 transition-all
                        ${!isCollapsed && 'mr-3'}
                        ${isCollapsed && hasActiveChild
                          ? 'text-blue-700'
                          : 'text-gray-400 group-hover:text-gray-500'}
                      `}
                      aria-hidden="true"
                    />
                    {!isCollapsed && <span className="truncate">{folder.name}</span>}
                  </span>
                  {!isCollapsed && (
                    isOpen ? (
                      <ChevronDown className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
                    )
                  )}
                </button>

                {!isCollapsed && isOpen && (
                  <div className="ml-4 space-y-1 border-l border-gray-200 pl-2">
                    {folder.items.length === 0 ? (
                      <div className="px-2 py-1.5 text-xs text-gray-400 italic">
                        Empty folder
                      </div>
                    ) : (
                      folder.items.map((item) => {
                        const isActive = pathname.startsWith(item.href)
                        return (
                          <Link
                            key={item.name}
                            href={item.href}
                            className={`
                              group flex items-center px-2 py-2 text-sm font-medium rounded-md transition-all
                              ${isActive
                                ? 'bg-blue-100 text-blue-700'
                                : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'}
                            `}
                          >
                            <item.icon
                              className={`
                                mr-3 h-4 w-4 shrink-0 transition-all
                                ${isActive ? 'text-blue-700' : 'text-gray-400 group-hover:text-gray-500'}
                              `}
                              aria-hidden="true"
                            />
                            <span className="truncate">{item.name}</span>
                          </Link>
                        )
                      })
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </nav>
      </div>

      <div className="border-t border-gray-200 p-2 shrink-0">
        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className={`flex w-full items-center rounded-md p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-900 transition-all ${isCollapsed ? 'justify-center' : ''
            }`}
          title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {isCollapsed ? <PanelLeftOpen className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
          {!isCollapsed && <span className="ml-3 text-sm font-medium truncate">Collapse</span>}
        </button>
      </div>
    </div>
  )
}
