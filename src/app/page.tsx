'use client'

import { motion } from 'framer-motion'
import { ArrowRight, Sparkles, Ear, Target, FileText, MessageSquare, Compass, ClipboardList } from 'lucide-react'
import Link from 'next/link'

const features = [
  {
    icon: Ear,
    title: 'Escucha la reunión',
    description: 'Detecta preguntas, objeciones y señales de compra en tiempo real, en español.',
  },
  {
    icon: Target,
    title: 'Objetivos en directo',
    description: 'Una lista viva de lo que esta reunión debe conseguir. Nunca te saltas el paso que cierra.',
  },
  {
    icon: MessageSquare,
    title: 'Réplicas al instante',
    description: 'Respuesta corta de 15s y versión fuerte de 45s, ligadas a tu oferta y al negocio del cliente.',
  },
  {
    icon: Compass,
    title: 'Siguiente paso',
    description: 'Liss te dice la única cosa más útil que decir ahora para avanzar hacia el cierre.',
  },
  {
    icon: ClipboardList,
    title: 'Modos de reunión',
    description: 'Validar, Brief y Cierre: cada uno con su objetivo y su resultado al terminar.',
  },
  {
    icon: FileText,
    title: 'Resultado listo',
    description: 'Scorecard, brief o propuesta con mensaje de seguimiento, generado automáticamente.',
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
            Entrar
          </Link>
          <Link
            href="/signup"
            className="bg-gold text-primary-foreground text-sm font-semibold px-5 py-2.5 rounded-xl hover:bg-gold-dark transition gold-glow"
          >
            Empezar gratis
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
              Tu copiloto de ventas en cada reunión
            </div>

            <h1 className="text-5xl md:text-7xl font-bold tracking-tight leading-tight mb-6">
              Cierra más{' '}
              <span className="gold-text">reuniones</span>
              {' '}sin improvisar
            </h1>

            <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-10 leading-relaxed">
              Liss te escucha mientras hablas con el cliente, detecta preguntas y objeciones,
              y te da la réplica justa — ligada a tu oferta — para que no se te escape ninguna venta.
            </p>

            <div className="flex items-center justify-center gap-4">
              <Link
                href="/signup"
                className="gold-gradient text-primary-foreground font-semibold px-8 py-4 rounded-xl text-lg hover:opacity-90 transition gold-glow inline-flex items-center gap-2"
              >
                Empezar gratis <ArrowRight className="w-5 h-5" />
              </Link>
              <Link
                href="/login"
                className="glass-card text-foreground font-medium px-8 py-4 rounded-xl text-lg hover:bg-white/5 transition"
              >
                Entrar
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
            <p className="text-muted-foreground text-sm mb-2">Hecho para cerrar webs y retainers con negocios locales</p>
            <p className="text-xs text-muted-foreground/60">Next.js · Supabase · OpenRouter · Deepgram</p>
          </div>
        </section>
      </main>
    </div>
  )
}
