'use client'

import { motion } from 'framer-motion'
import { ArrowRight, Sparkles, Brain, Ear, ShieldCheck, FileText, MessageSquare } from 'lucide-react'
import Link from 'next/link'

const features = [
  {
    icon: Ear,
    title: 'Live Question Detection',
    description: 'Detects what investors are really asking — defensibility, traction, team, market, or financials.',
  },
  {
    icon: Brain,
    title: 'Your Founder Brain',
    description: 'Upload your deck, metrics, and notes. Liss learns your business and answers from your data.',
  },
  {
    icon: MessageSquare,
    title: 'Smart Answer Cards',
    description: 'Short 15-second answer. Strong 45-second answer. Follow-up question. All with evidence.',
  },
  {
    icon: ShieldCheck,
    title: 'Red Flag Detector',
    description: 'Catches weak answers, missing metrics, vague claims, and overtalking before investors notice.',
  },
  {
    icon: FileText,
    title: 'Post-Call Actions',
    description: 'Auto-generates follow-up emails, objection logs, promised materials, and CRM updates.',
  },
  {
    icon: Sparkles,
    title: 'Prep Mode Simulator',
    description: 'Practice with AI-generated investor questions. Get feedback before the real call.',
  },
]

export default function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <div className="fixed inset-0 bg-noise pointer-events-none" />

      <nav className="relative z-50 flex items-center justify-between px-6 py-5 max-w-7xl mx-auto">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 gold-gradient rounded-lg flex items-center justify-center">
            <span className="text-primary-foreground font-bold text-sm">L</span>
          </div>
          <span className="font-bold text-lg tracking-tight">Liss</span>
        </div>
        <div className="flex items-center gap-4">
          <Link
            href="/login"
            className="text-sm text-muted-foreground hover:text-foreground transition"
          >
            Sign In
          </Link>
          <Link
            href="/signup"
            className="bg-gold text-primary-foreground text-sm font-semibold px-5 py-2.5 rounded-xl hover:bg-gold-dark transition gold-glow"
          >
            Start Free
          </Link>
        </div>
      </nav>

      <main className="relative z-10">
        <section className="max-w-7xl mx-auto px-6 pt-24 pb-20">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
            className="text-center max-w-4xl mx-auto"
          >
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass-card text-xs text-gold font-medium mb-8">
              <Sparkles className="w-3.5 h-3.5" />
              Your fundraising brain during investor calls
            </div>

            <h1 className="text-5xl md:text-7xl font-bold tracking-tight leading-tight mb-6">
              Never fumble an{' '}
              <span className="gold-text">investor question</span>
              {' '}again
            </h1>

            <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-10 leading-relaxed">
              Liss listens to your investor calls, detects the question behind the question,
              and gives you crisp, investor-ready answers — pulled from your deck, metrics, docs, and past calls.
            </p>

            <div className="flex items-center justify-center gap-4">
              <Link
                href="/signup"
                className="gold-gradient text-primary-foreground font-semibold px-8 py-4 rounded-xl text-lg hover:opacity-90 transition gold-glow inline-flex items-center gap-2"
              >
                Build Your Brain <ArrowRight className="w-5 h-5" />
              </Link>
              <Link
                href="/login"
                className="glass-card text-foreground font-medium px-8 py-4 rounded-xl text-lg hover:bg-white/5 transition"
              >
                Watch Demo
              </Link>
            </div>
          </motion.div>
        </section>

        <section className="max-w-7xl mx-auto px-6 pb-24">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="grid md:grid-cols-2 lg:grid-cols-3 gap-5"
          >
            {features.map((feature, i) => (
              <motion.div
                key={feature.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="glass-card rounded-2xl p-6 hover:bg-white/[0.04] transition group"
              >
                <div className="w-10 h-10 rounded-xl bg-gold/10 flex items-center justify-center mb-4 group-hover:bg-gold/20 transition">
                  <feature.icon className="w-5 h-5 text-gold" />
                </div>
                <h3 className="font-semibold mb-2">{feature.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {feature.description}
                </p>
              </motion.div>
            ))}
          </motion.div>
        </section>

        <section className="border-t border-border py-16">
          <div className="max-w-7xl mx-auto px-6 text-center">
            <p className="text-muted-foreground text-sm mb-2">Part of the 12 Startups in 12 Months challenge</p>
            <p className="text-xs text-muted-foreground/60">Built with Next.js, Supabase, and OpenRouter</p>
          </div>
        </section>
      </main>
    </div>
  )
}
