'use client'

import { motion } from 'framer-motion'
import { Phone, Brain, FileText } from 'lucide-react'
import Link from 'next/link'

const stats = [
  { label: 'Reuniones este mes', value: '0', change: 'Empezar', href: '/dashboard/call' },
  { label: 'Material cargado', value: '0', change: 'Sube la oferta y fotos', href: '/dashboard/brain' },
  { label: 'Detectado', value: '0', change: 'Preguntas y objeciones', href: '/dashboard/call' },
  { label: 'Clientes', value: '0', change: 'En seguimiento', href: '/dashboard/prep' },
]

const quickActions = [
  {
    icon: Phone,
    title: 'Empezar reunión',
    description: 'Lanza el copiloto para tu próxima reunión de ventas',
    href: '/dashboard/call',
  },
  {
    icon: Brain,
    title: 'Sube el material',
    description: 'Oferta, preview, fotos y notas del cliente',
    href: '/dashboard/brain',
  },
  {
    icon: FileText,
    title: 'Preparar',
    description: 'Ensaya objeciones antes de la reunión',
    href: '/dashboard/prep',
  },
]

export default function DashboardPage() {
  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Panel</h1>
        <p className="text-muted-foreground text-sm mt-1">Tu centro de mando de ventas</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat, i) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
          >
            <Link href={stat.href} className="glass-card rounded-2xl p-5 block hover:bg-white/[0.04] transition">
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">
                {stat.label}
              </p>
              <p className="text-3xl font-bold mb-1">{stat.value}</p>
              <p className="text-xs text-muted-foreground/60">{stat.change}</p>
            </Link>
          </motion.div>
        ))}
      </div>

      <div>
        <h2 className="text-lg font-semibold mb-4">Acciones rápidas</h2>
        <div className="grid md:grid-cols-3 gap-4">
          {quickActions.map((action, i) => (
            <motion.div
              key={action.title}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 + i * 0.1 }}
            >
              <Link
                href={action.href}
                className="glass-card rounded-2xl p-6 block group hover:bg-white/[0.04] transition"
              >
                <div className="w-10 h-10 rounded-xl bg-gold/10 flex items-center justify-center mb-4 group-hover:bg-gold/20 transition">
                  <action.icon className="w-5 h-5 text-gold" />
                </div>
                <h3 className="font-semibold mb-1">{action.title}</h3>
                <p className="text-sm text-muted-foreground">{action.description}</p>
              </Link>
            </motion.div>
          ))}
        </div>
      </div>

      <div className="glass-card rounded-2xl p-6 border-gold/10">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="font-semibold mb-1">Primeros pasos</h3>
            <p className="text-sm text-muted-foreground">Deja Liss listo para tu próxima reunión</p>
          </div>
          <div className="w-8 h-8 rounded-full bg-gold/10 flex items-center justify-center">
            <span className="text-xs font-bold text-gold">0/4</span>
          </div>
        </div>
        <div className="mt-4 space-y-2">
          {[
            { label: 'Conecta tu proveedor LLM (Ajustes)', done: false },
            { label: 'Rellena tu perfil de negocio', done: false },
            { label: 'Sube el material del cliente', done: false },
            { label: 'Haz una reunión de prueba', done: false },
          ].map((item) => (
            <div key={item.label} className="flex items-center gap-3 text-sm">
              <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                item.done ? 'bg-gold border-gold' : 'border-border'
              }`}>
                {item.done && <div className="w-2 h-2 rounded-full bg-primary-foreground" />}
              </div>
              <span className={item.done ? 'text-muted-foreground/60 line-through' : ''}>
                {item.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
