'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { Mail, Lock, ArrowRight, Building2, Eye, EyeOff } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/components/providers'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'

export default function SignupPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [company, setCompany] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [confirmationEmail, setConfirmationEmail] = useState('')
  const { signUp } = useAuth()
  const router = useRouter()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setIsLoading(true)
    setError('')

    const { error, needsConfirmation } = await signUp(email, password, company)
    if (error) {
      setError(error)
      setIsLoading(false)
      return
    }

    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      await supabase.from('profiles').upsert({
        id: user.id,
        email,
        company_name: company || null,
      })
      router.push('/dashboard')
      return
    }

    if (needsConfirmation) {
      setConfirmationEmail(email)
      setIsLoading(false)
      return
    }

    router.push('/dashboard')
  }

  return (
    <div className="min-h-screen bg-background flex">
      <div className="fixed inset-0 bg-noise pointer-events-none" />

      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-gold/[0.03] to-transparent" />
        <div className="relative z-10 p-12 flex flex-col justify-between h-full">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 gold-gradient rounded-lg flex items-center justify-center">
              <span className="text-primary-foreground font-bold text-sm">L</span>
            </div>
            <span className="font-bold text-lg">Liss</span>
          </div>

          <div className="max-w-md">
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8 }}
            >
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full glass-card text-xs text-gold font-medium mb-6">
                Tu método de ventas, en directo
              </div>
              <h1 className="text-4xl font-bold tracking-tight mb-4">
                Prepara, escucha{' '}
                <span className="gold-text">y cierra.</span>
              </h1>
              <p className="text-muted-foreground leading-relaxed">
                Liss conoce tus soluciones y a cada cliente. En la reunión te dice qué preguntar,
                detecta Dolor, Dinero y Deseo, y al terminar te deja el resumen y el seguimiento.
              </p>
            </motion.div>
          </div>

          <div className="text-xs text-muted-foreground/60">
            Hecho en Dénia
          </div>
        </div>
      </div>

      <div className="w-full lg:w-1/2 flex items-center justify-center p-8 relative z-10">
        <motion.div
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6 }}
          className="w-full max-w-md"
        >
          <div className="lg:hidden flex items-center gap-2 mb-8">
            <div className="w-8 h-8 gold-gradient rounded-lg flex items-center justify-center">
              <span className="text-primary-foreground font-bold text-xs">L</span>
            </div>
            <span className="font-bold text-lg">Liss</span>
          </div>

          <div className="mb-8">
            <h2 className="text-3xl font-bold mb-2">Crea tu cuenta</h2>
            <p className="text-muted-foreground">
              {confirmationEmail ? 'Confirma tu email para continuar' : 'Tu copiloto de ventas, listo en un minuto'}
            </p>
          </div>

          {confirmationEmail ? (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass-card rounded-2xl p-5 space-y-4"
            >
              <div className="w-10 h-10 rounded-xl bg-gold/10 flex items-center justify-center">
                <Mail className="w-5 h-5 text-gold" />
              </div>
              <div>
                <h3 className="font-semibold mb-1">Revisa tu bandeja de entrada</h3>
                <p className="text-sm text-muted-foreground">
                  Te hemos enviado un enlace a {confirmationEmail}. Ábrelo para activar la cuenta y entrar.
                </p>
              </div>
              <button
                onClick={async () => {
                  const { error } = await supabase.auth.resend({
                    type: 'signup',
                    email: confirmationEmail,
                    options: { emailRedirectTo: `${window.location.origin}/dashboard` },
                  })
                  if (error) toast.error(error.message)
                  else toast.success('Enlace reenviado')
                }}
                className="glass-card text-sm px-4 py-2.5 rounded-xl hover:bg-white/[0.04] transition"
              >
                Reenviar el enlace
              </button>
              <Link href="/login" className="block text-sm text-gold hover:text-gold-light">
                Ir a iniciar sesión
              </Link>
            </motion.div>
          ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm text-muted-foreground mb-2">Empresa o marca</label>
              <div className="relative">
                <Building2 className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="Paradax"
                  className="w-full bg-white/5 border border-border rounded-xl py-3.5 pl-11 pr-4 text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/50 transition text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm text-muted-foreground mb-2">Email</label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@email.com"
                  className="w-full bg-white/5 border border-border rounded-xl py-3.5 pl-11 pr-4 text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/50 transition text-sm"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-sm text-muted-foreground mb-2">Contraseña</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 8 caracteres"
                  className="w-full bg-white/5 border border-border rounded-xl py-3.5 pl-11 pr-11 text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/50 transition text-sm"
                  required
                  minLength={8}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm"
              >
                {error}
              </motion.div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full gold-gradient text-primary-foreground font-semibold py-3.5 rounded-xl hover:opacity-90 transition flex items-center justify-center gap-2 disabled:opacity-50 gold-glow"
            >
              {isLoading ? (
                <div className="w-5 h-5 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
              ) : (
                <>
                  Crear cuenta <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
          )}

          {!confirmationEmail && <p className="mt-8 text-center text-sm text-muted-foreground">
            ¿Ya tienes cuenta?{' '}
            <Link href="/login" className="text-gold hover:text-gold-light font-medium">
              Entrar
            </Link>
          </p>}
        </motion.div>
      </div>
    </div>
  )
}
