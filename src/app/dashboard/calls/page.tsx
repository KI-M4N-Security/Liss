'use client'

import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Phone, Calendar, Clock, ChevronRight, Trash2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/components/providers'
import { toast } from 'sonner'

interface CallRow {
  id: string
  user_id: string
  investor_name: string | null
  investor_firm: string | null
  status: string
  duration_seconds: number | null
  recorded: boolean
  summary: string | null
  created_at: string
}

export default function CallsPage() {
  const { user } = useAuth()
  const [calls, setCalls] = useState<CallRow[]>([])
  const [now] = useState(() => Date.now())
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    supabase
      .from('calls')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (data) setCalls(data as CallRow[])
      })
  }, [user])

  async function handleDelete(id: string) {
    const session = await supabase.auth.getSession()
    const token = session.data.session?.access_token
    const res = await fetch(`/api/calls/${id}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
    if (res.ok) {
      setCalls((prev) => prev.filter((c) => c.id !== id))
      toast.success('Reunión eliminada')
    } else {
      toast.error('No se pudo eliminar')
    }
    setConfirmDelete(null)
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Historial</h1>
        <p className="text-muted-foreground text-sm mt-1">Tus reuniones, su transcripción y el resultado de cada una</p>
      </div>

      {calls.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center">
          <Phone className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-muted-foreground text-sm">Aún no hay reuniones. Empieza una (o prueba el modo manual) y aparecerá aquí.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {calls.map((call, i) => (
            <motion.div
              key={call.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="glass-card rounded-xl p-5 flex items-center justify-between group"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-gold/10 flex items-center justify-center flex-shrink-0">
                  <Phone className="w-4 h-4 text-gold" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <p className="text-sm font-medium truncate">
                      {call.investor_name || 'Reunión'}
                    </p>
                    {call.investor_firm && (
                      <span className="text-xs text-muted-foreground/60">{call.investor_firm}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground/60">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {new Date(call.created_at).toLocaleDateString()}
                    </span>
                    {call.duration_seconds && (
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {Math.floor(call.duration_seconds / 60)}m
                      </span>
                    )}
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium ${
                      call.status === 'completed' ? 'bg-green-500/10 text-green-400' :
                      call.status === 'live' ? 'bg-gold/10 text-gold' :
                      'bg-muted/10 text-muted-foreground'
                    }`}>
                      {call.status === 'completed'
                        ? 'cerrada'
                        : call.status === 'live' && now - new Date(call.created_at).getTime() > 3 * 3600_000
                          ? 'sin cerrar'
                          : call.status === 'live' ? 'en directo' : call.status}
                    </span>
                  </div>
                  {call.summary && (
                    <p className="text-xs text-muted-foreground/80 mt-1.5 line-clamp-1">{call.summary}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {confirmDelete === call.id ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleDelete(call.id)}
                      className="text-[10px] bg-destructive/20 text-destructive px-2 py-1 rounded-lg hover:bg-destructive/30 transition font-medium"
                    >
                      Eliminar
                    </button>
                    <button
                      onClick={() => setConfirmDelete(null)}
                      className="text-[10px] text-muted-foreground/60 hover:text-muted-foreground px-2 py-1 rounded-lg transition"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmDelete(call.id)}
                    className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-muted-foreground/30 hover:text-destructive hover:bg-destructive/10 transition-all"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
                <ChevronRight className="w-4 h-4 text-muted-foreground/30 group-hover:text-muted-foreground transition" />
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  )
}
