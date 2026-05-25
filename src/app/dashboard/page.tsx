'use client'

import { motion } from 'framer-motion'
import { Phone, Brain, FileText } from 'lucide-react'
import Link from 'next/link'

const stats = [
  { label: 'Calls This Month', value: '0', change: '3 free remaining', href: '/dashboard/call' },
  { label: 'Brain Documents', value: '0', change: 'Upload your deck', href: '/dashboard/brain' },
  { label: 'Questions Analyzed', value: '0', change: 'Start a call', href: '/dashboard/call' },
  { label: 'Investors Tracked', value: '0', change: 'Prep mode', href: '/dashboard/prep' },
]

const quickActions = [
  {
    icon: Brain,
    title: 'Upload your deck',
    description: 'Feed Liss your pitch deck, metrics, and notes',
    href: '/dashboard/brain',
  },
  {
    icon: Phone,
    title: 'Start a live call',
    description: 'Launch the copilot for your next investor meeting',
    href: '/dashboard/call',
  },
  {
    icon: FileText,
    title: 'Prep Mode',
    description: 'Practice with AI-generated investor questions',
    href: '/dashboard/prep',
  },
]

export default function DashboardPage() {
  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground text-sm mt-1">Your fundraising command center</p>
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
        <h2 className="text-lg font-semibold mb-4">Quick Actions</h2>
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
            <h3 className="font-semibold mb-1">Setup Checklist</h3>
            <p className="text-sm text-muted-foreground">Get Liss ready for your next investor call</p>
          </div>
          <div className="w-8 h-8 rounded-full bg-gold/10 flex items-center justify-center">
            <span className="text-xs font-bold text-gold">0/4</span>
          </div>
        </div>
        <div className="mt-4 space-y-2">
          {[
            { label: 'Upload your pitch deck', done: false },
            { label: 'Add company metrics', done: false },
            { label: 'Connect your LLM provider', done: false },
            { label: 'Schedule a practice call', done: false },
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
