'use client'

import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  LayoutDashboard, Brain, Phone, ScrollText, FileText, Settings,
  LogOut, Menu, ChevronLeft, Users, BookOpen
} from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '@/components/providers'
import { AuthGuard } from '@/components/shared/auth-guard'
import { startCloudSync, type SyncStatus } from '@/lib/cloudSync'

const SYNC_LABELS: Record<SyncStatus, { text: string; dot: string; title: string }> = {
  idle: { text: 'Local', dot: 'bg-muted-foreground/40', title: 'Guardado en este navegador' },
  syncing: { text: 'Sincronizando', dot: 'bg-gold animate-pulse', title: 'Guardando en la nube' },
  ok: { text: 'En la nube', dot: 'bg-green-400', title: 'Clientes, soluciones y perfil sincronizados' },
  offline: { text: 'Sin conexión', dot: 'bg-amber-400', title: 'Se guarda en local y se sincroniza al volver' },
  'needs-schema': { text: 'Falta el SQL', dot: 'bg-red-400', title: 'Ejecuta supabase/schema.sql para activar la sincronización' },
}

/** Keeps the sales memory (clients, solutions, profile) in sync with Supabase. */
function CloudSyncStatus() {
  const { user } = useAuth()
  const [status, setStatus] = useState<SyncStatus>('idle')
  useEffect(() => {
    if (!user?.id) return
    return startCloudSync(user.id, setStatus)
  }, [user?.id])
  const s = SYNC_LABELS[status]
  return (
    <div className="hidden sm:flex items-center gap-1.5 text-xs text-muted-foreground/70" title={s.title}>
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
      <span>{s.text}</span>
    </div>
  )
}

const navItems = [
  { href: '/dashboard', icon: LayoutDashboard, label: 'Panel' },
  { href: '/dashboard/call', icon: Phone, label: 'Reunión en directo' },
  { href: '/dashboard/clients', icon: Users, label: 'Clientes' },
  { href: '/dashboard/playbook', icon: BookOpen, label: 'Método' },
  { href: '/dashboard/brain', icon: Brain, label: 'Documentos' },
  { href: '/dashboard/calls', icon: ScrollText, label: 'Historial' },
  { href: '/dashboard/prep', icon: FileText, label: 'Preparar (inversores)' },
  { href: '/dashboard/settings', icon: Settings, label: 'Ajustes' },
]

function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const pathname = usePathname()
  const { signOut, profile } = useAuth()
  const router = useRouter()

  return (
    <aside
      className={`fixed top-0 left-0 z-40 h-screen bg-sidebar border-r border-sidebar-border transition-all duration-300 ${
        collapsed ? 'w-16' : 'w-60'
      }`}
    >
      <div className="flex flex-col h-full">
        <div className={`flex items-center h-16 px-4 border-b border-sidebar-border ${collapsed ? 'justify-center' : 'justify-between'}`}>
          {!collapsed && (
            <Link href="/dashboard" className="flex items-center gap-2.5">
              <div className="w-7 h-7 gold-gradient rounded-lg flex items-center justify-center flex-shrink-0">
                <span className="text-primary-foreground font-bold text-xs">L</span>
              </div>
              <span className="font-bold text-base tracking-tight">Liss</span>
            </Link>
          )}
          {collapsed && (
            <Link href="/dashboard">
              <div className="w-7 h-7 gold-gradient rounded-lg flex items-center justify-center">
                <span className="text-primary-foreground font-bold text-xs">L</span>
              </div>
            </Link>
          )}
          <button
            onClick={onToggle}
            className="text-muted-foreground hover:text-foreground transition hidden lg:block"
          >
            <ChevronLeft className={`w-4 h-4 transition-transform ${collapsed ? 'rotate-180' : ''}`} />
          </button>
        </div>

        <nav className="flex-1 py-4 px-2 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const isActive = pathname === item.href
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition text-sm ${
                  collapsed ? 'justify-center px-2' : ''
                } ${
                  isActive
                    ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                    : 'text-muted-foreground hover:text-foreground hover:bg-white/[0.03]'
                }`}
                title={collapsed ? item.label : undefined}
              >
                <item.icon className="w-4.5 h-4.5 flex-shrink-0" />
                {!collapsed && <span>{item.label}</span>}
              </Link>
            )
          })}
        </nav>

        <div className={`p-3 border-t border-sidebar-border ${collapsed ? 'px-2' : ''}`}>
          {!collapsed && profile && (
            <div className="flex items-center gap-3 px-3 py-2 mb-2">
              <div className="w-8 h-8 rounded-full gold-gradient flex items-center justify-center text-primary-foreground font-bold text-xs flex-shrink-0">
                {profile.company_name?.charAt(0) || 'U'}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium truncate">{profile.company_name || 'Tu cuenta'}</p>
                <p className="text-xs text-muted-foreground truncate">{profile.email}</p>
              </div>
            </div>
          )}
          <button
            onClick={async () => { await signOut(); router.push('/') }}
            className={`flex items-center gap-3 text-muted-foreground hover:text-destructive transition w-full ${
              collapsed ? 'justify-center' : 'px-3'
            } py-2.5 text-sm rounded-xl hover:bg-destructive/5`}
            title={collapsed ? 'Salir' : undefined}
          >
            <LogOut className="w-4.5 h-4.5" />
            {!collapsed && <span>Salir</span>}
          </button>
        </div>
      </div>
    </aside>
  )
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <AuthGuard>
      <div className="min-h-screen bg-background">
        <div className="fixed inset-0 bg-noise pointer-events-none" />

        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-black/50 z-30 lg:hidden"
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ type: 'spring', damping: 25 }}
              className="fixed inset-y-0 left-0 z-50 lg:hidden"
            >
              <div className="h-full w-60">
                <Sidebar collapsed={false} onToggle={() => {}} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="hidden lg:block">
          <Sidebar
            collapsed={sidebarCollapsed}
            onToggle={() => setSidebarCollapsed(!sidebarCollapsed)}
          />
        </div>

        <div className={`transition-all duration-300 ${sidebarCollapsed ? 'lg:ml-16' : 'lg:ml-60'}`}>
          <header className="sticky top-0 z-20 h-14 border-b border-border bg-background/80 backdrop-blur-xl flex items-center px-4 lg:px-6">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden text-muted-foreground hover:text-foreground mr-3"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex-1" />
            <div className="flex items-center gap-3">
              <CloudSyncStatus />
            </div>
          </header>

          <main className="p-4 lg:p-6 relative z-10">
            {children}
          </main>
        </div>
      </div>
    </AuthGuard>
  )
}
