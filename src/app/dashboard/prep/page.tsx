'use client'

import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { TwinShotImport } from '@/components/twinshot/TwinShotImport'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Sparkles, Target, Send, Brain,
  Shield, TrendingUp, Users, DollarSign, Building2, Lightbulb, AlertTriangle,
  User, Briefcase, RotateCcw
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/components/providers'

const staticQuestions = [
  { category: 'Defensibility', icon: Shield, questions: [
    'What is your moat? How do you defend against competitors?',
    'What proprietary technology do you have?',
    'How easy is it for someone to copy what you are building?',
  ]},
  { category: 'Traction', icon: TrendingUp, questions: [
    'What is your MRR growth rate month over month?',
    'What is your customer acquisition cost and LTV?',
    'How many paying customers do you have?',
  ]},
  { category: 'Team', icon: Users, questions: [
    'Why is your team the right team to build this?',
    'What relevant experience does your founding team have?',
    'What key hires are you planning to make?',
  ]},
  { category: 'Market', icon: Target, questions: [
    'How big is your total addressable market?',
    'What is your go-to-market strategy?',
    'Who is your ideal customer profile?',
  ]},
  { category: 'Financials', icon: DollarSign, questions: [
    'What is your burn rate and how much runway do you have?',
    'What are your unit economics?',
    'How much are you raising and what is the valuation?',
  ]},
  { category: 'Business Model', icon: Building2, questions: [
    'How do you make money?',
    'What is your pricing strategy?',
    'What are your gross margins?',
  ]},
]

interface GeneratedQuestion {
  category: string
  question: string
}

function InvestorPrepPage() {
  const { user } = useAuth()
  const [activeTab, setActiveTab] = useState<'static' | 'investor'>('static')
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
  const [selectedQuestion, setSelectedQuestion] = useState<string | null>(null)
  const [answer, setAnswer] = useState('')
  const [feedback, setFeedback] = useState<string | null>(null)
  const [isAnalyzing, setIsAnalyzing] = useState(false)

  const [generatedQuestions, setGeneratedQuestions] = useState<GeneratedQuestion[] | null>(null)
  const [generating, setGenerating] = useState(false)

  const [investorForm, setInvestorForm] = useState({
    name: '',
    firm: '',
    checkSize: '',
    thesis: '',
    stage: '',
  })
  const [brief, setBrief] = useState<{
    talkingPoints: string[]
    dangerZones: string[]
    suggestedAsk: string
    mutualFit: string
  } | null>(null)
  const [briefLoading, setBriefLoading] = useState(false)

  async function getLLMHeaders() {
    const saved = localStorage.getItem('liss-llm-config')
    const session = await supabase.auth.getSession()
    let apiKey = ''
    let model = 'mistralai/mistral-7b-instruct'
    if (saved) {
      try {
        const config = JSON.parse(saved)
        apiKey = config.apiKey || ''
        model = config.model || model
      } catch {}
    }
    return {
      'Content-Type': 'application/json',
      'x-user-id': user?.id || '',
      'x-api-key': apiKey,
      'x-model': model,
      ...(session.data.session?.access_token
        ? { Authorization: `Bearer ${session.data.session.access_token}` }
        : {}),
    }
  }

  async function generateQuestions() {
    setGenerating(true)
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: await getLLMHeaders(),
        body: JSON.stringify({ action: 'generate_prep_questions', company_stage: 'seed' }),
      })
      const data = await res.json()
      if (data.questions) setGeneratedQuestions(data.questions)
    } catch {}
    setGenerating(false)
  }

  async function generateBrief() {
    setBriefLoading(true)
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: await getLLMHeaders(),
        body: JSON.stringify({
          action: 'prep_brief',
          investor_name: investorForm.name,
          firm: investorForm.firm,
          check_size: investorForm.checkSize,
          thesis: investorForm.thesis,
          stage: investorForm.stage,
        }),
      })
      const data = await res.json()
      setBrief(data)
    } catch {}
    setBriefLoading(false)
  }

  async function handleSubmitAnswer() {
    if (!selectedQuestion || !answer.trim()) return
    setIsAnalyzing(true)
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: await getLLMHeaders(),
        body: JSON.stringify({ action: 'feedback', question: selectedQuestion, answer }),
      })
      const data = await res.json()
      setFeedback(data.feedback || 'Good answer! Consider adding specific metrics.')
    } catch {
      setFeedback('Good start! Try adding more specific data points from your business.')
    } finally {
      setIsAnalyzing(false)
    }
  }

  const currentCategory = staticQuestions.find((c) => c.category === selectedCategory)

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Prep Mode</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Practice answers, generate questions from your Brain, and prepare for specific investors.
        </p>
      </div>

      <div className="flex border-b border-border">
        <button
          onClick={() => setActiveTab('static')}
          className={`px-5 py-3 text-sm font-medium border-b-2 transition ${
            activeTab === 'static'
              ? 'border-gold text-gold'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <Brain className="w-4 h-4 inline mr-2" />
          Practice Questions
        </button>
        <button
          onClick={() => setActiveTab('investor')}
          className={`px-5 py-3 text-sm font-medium border-b-2 transition ${
            activeTab === 'investor'
              ? 'border-gold text-gold'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <Briefcase className="w-4 h-4 inline mr-2" />
          Investor Prep
        </button>
      </div>

      {activeTab === 'static' && (
        <div className="grid lg:grid-cols-5 gap-6">
          <div className="lg:col-span-2 space-y-2">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                Question Categories
              </p>
              <button
                onClick={generateQuestions}
                disabled={generating}
                className="text-xs text-gold hover:text-gold-light transition flex items-center gap-1"
              >
                {generating ? (
                  <><div className="w-3 h-3 border border-gold border-t-transparent rounded-full animate-spin" /> Generating...</>
                ) : (
                  <><Sparkles className="w-3 h-3" /> Generate from Brain</>
                )}
              </button>
            </div>

            {staticQuestions.map((cat) => (
              <button
                key={cat.category}
                onClick={() => { setSelectedCategory(cat.category); setSelectedQuestion(null); setAnswer(''); setFeedback(null) }}
                className={`w-full glass-card rounded-xl p-4 text-left flex items-center gap-3 transition ${
                  selectedCategory === cat.category ? 'border-gold/30 bg-gold/5' : 'hover:bg-white/[0.03]'
                }`}
              >
                <div className="w-8 h-8 rounded-lg bg-gold/10 flex items-center justify-center flex-shrink-0">
                  <cat.icon className="w-4 h-4 text-gold" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium">{cat.category}</p>
                  <p className="text-xs text-muted-foreground/60">{cat.questions.length} questions</p>
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-3 space-y-4">
            {generatedQuestions && (
              <div className="glass-card rounded-2xl p-4 border-gold/20">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-medium text-gold uppercase tracking-wider flex items-center gap-1">
                    <Sparkles className="w-3 h-3" /> AI-Generated Questions
                  </span>
                  <button onClick={() => setGeneratedQuestions(null)} className="text-xs text-muted-foreground hover:text-foreground">
                    Dismiss
                  </button>
                </div>
                <div className="grid gap-2">
                  {generatedQuestions.map((q, i) => (
                    <button
                      key={i}
                      onClick={() => { setSelectedQuestion(q.question); setAnswer(''); setFeedback(null); setSelectedCategory(null) }}
                      className={`text-left glass-card rounded-xl p-3 text-sm transition ${
                        selectedQuestion === q.question ? 'border-gold/30 bg-gold/5' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <span className="text-[10px] uppercase text-gold font-medium">{q.category}</span>
                      <p className="text-xs mt-0.5">&ldquo;{q.question}&rdquo;</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedCategory && currentCategory ? (
              <>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">
                  {selectedCategory} Questions
                </p>
                <div className="space-y-2">
                  {currentCategory.questions.map((q) => (
                    <button
                      key={q}
                      onClick={() => { setSelectedQuestion(q); setAnswer(''); setFeedback(null) }}
                      className={`w-full glass-card rounded-xl p-4 text-left transition ${
                        selectedQuestion === q ? 'border-gold/30 bg-gold/5' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <p className="text-sm">&ldquo;{q}&rdquo;</p>
                    </button>
                  ))}
                </div>
              </>
            ) : !generatedQuestions && (
              <div className="glass-card rounded-2xl p-12 text-center">
                <Sparkles className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-muted-foreground text-sm">
                  Select a category to practice, or generate questions from your Founder Brain
                </p>
              </div>
            )}

            {selectedQuestion && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="glass-card rounded-2xl p-5 space-y-4"
              >
                <div className="flex items-start gap-2">
                  <Brain className="w-4 h-4 text-gold mt-0.5" />
                  <p className="text-sm font-medium">&ldquo;{selectedQuestion}&rdquo;</p>
                </div>

                <textarea
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder="Type your answer here..."
                  className="w-full bg-white/5 border border-border rounded-xl p-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/50 resize-none h-32"
                />

                <button
                  onClick={handleSubmitAnswer}
                  disabled={isAnalyzing || !answer.trim()}
                  className="gold-gradient text-primary-foreground font-semibold py-2.5 px-5 rounded-xl hover:opacity-90 transition flex items-center gap-2 text-sm disabled:opacity-50"
                >
                  {isAnalyzing ? (
                    <><div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" /> Analyzing...</>
                  ) : (
                    <>Get Feedback <Send className="w-3.5 h-3.5" /></>
                  )}
                </button>

                <AnimatePresence>
                  {feedback && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="glass-card rounded-xl p-4 border-gold/10"
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <Lightbulb className="w-3.5 h-3.5 text-gold" />
                        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">AI Feedback</span>
                      </div>
                      <p className="text-sm text-muted-foreground">{feedback}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'investor' && (
        <div className="grid lg:grid-cols-5 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="glass-card rounded-2xl p-5 space-y-4">
              <h3 className="font-medium text-sm flex items-center gap-2">
                <User className="w-4 h-4 text-gold" />
                Investor Details
              </h3>
              <div className="space-y-3">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Investor Name</label>
                  <input
                    value={investorForm.name}
                    onChange={(e) => setInvestorForm({ ...investorForm, name: e.target.value })}
                    placeholder="e.g. Marc Andreessen"
                    className="w-full bg-white/5 border border-border rounded-xl px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/50"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Firm</label>
                  <input
                    value={investorForm.firm}
                    onChange={(e) => setInvestorForm({ ...investorForm, firm: e.target.value })}
                    placeholder="e.g. A16Z"
                    className="w-full bg-white/5 border border-border rounded-xl px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/50"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Check Size</label>
                  <input
                    value={investorForm.checkSize}
                    onChange={(e) => setInvestorForm({ ...investorForm, checkSize: e.target.value })}
                    placeholder="e.g. $1M-$3M"
                    className="w-full bg-white/5 border border-border rounded-xl px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/50"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Investment Thesis / Focus</label>
                  <textarea
                    value={investorForm.thesis}
                    onChange={(e) => setInvestorForm({ ...investorForm, thesis: e.target.value })}
                    placeholder="e.g. AI infrastructure, early-stage B2B SaaS..."
                    className="w-full bg-white/5 border border-border rounded-xl px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/50 resize-none h-20"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Preferred Stage</label>
                  <input
                    value={investorForm.stage}
                    onChange={(e) => setInvestorForm({ ...investorForm, stage: e.target.value })}
                    placeholder="e.g. Seed, Series A"
                    className="w-full bg-white/5 border border-border rounded-xl px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-gold/50"
                  />
                </div>
                <button
                  onClick={generateBrief}
                  disabled={briefLoading || !investorForm.name.trim()}
                  className="w-full gold-gradient text-primary-foreground font-semibold py-2.5 rounded-xl hover:opacity-90 transition flex items-center justify-center gap-2 text-sm disabled:opacity-50"
                >
                  {briefLoading ? (
                    <><div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" /> Generating Brief...</>
                  ) : (
                    <><Brain className="w-4 h-4" /> Generate Brief</>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-3 space-y-4">
            {brief ? (
              <div className="space-y-4">
                <div className="glass-card rounded-2xl p-5">
                  <h3 className="font-medium text-sm flex items-center gap-2 mb-4">
                    <Target className="w-4 h-4 text-gold" />
                    Talking Points
                  </h3>
                  <ul className="space-y-2">
                    {brief.talkingPoints.map((point, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm">
                        <span className="w-1.5 h-1.5 rounded-full bg-gold mt-1.5 flex-shrink-0" />
                        <span className="text-muted-foreground">{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="glass-card rounded-2xl p-5 border-red-500/10">
                  <h3 className="font-medium text-sm flex items-center gap-2 mb-4">
                    <AlertTriangle className="w-4 h-4 text-red-400" />
                    Danger Zones
                  </h3>
                  <ul className="space-y-2">
                    {brief.dangerZones.map((zone, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm">
                        <span className="w-1.5 h-1.5 rounded-full bg-red-400 mt-1.5 flex-shrink-0" />
                        <span className="text-muted-foreground">{zone}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="glass-card rounded-2xl p-5">
                    <h3 className="font-medium text-sm flex items-center gap-2 mb-2">
                      <DollarSign className="w-4 h-4 text-gold" />
                      Suggested Ask
                    </h3>
                    <p className="text-sm text-muted-foreground">{brief.suggestedAsk}</p>
                  </div>
                  <div className="glass-card rounded-2xl p-5">
                    <h3 className="font-medium text-sm flex items-center gap-2 mb-2">
                      <Users className="w-4 h-4 text-gold" />
                      Mutual Fit
                    </h3>
                    <p className="text-sm text-muted-foreground">{brief.mutualFit}</p>
                  </div>
                </div>

                <button
                  onClick={() => setBrief(null)}
                  className="glass-card text-sm px-4 py-2.5 rounded-xl hover:bg-white/[0.04] transition flex items-center gap-2"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Start Over
                </button>
              </div>
            ) : (
              <div className="glass-card rounded-2xl p-12 text-center">
                <Briefcase className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-muted-foreground text-sm">
                  Fill in investor details and generate a brief with talking points, danger zones, and suggested ask
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/** `?twinshot=<leadId>&api=<base>` comes from TwinShot's "Llamar con Liss": import the lead, then prep. */
function PrepRouter() {
  const params = useSearchParams()
  const lead = params.get('twinshot')
  if (lead) return <TwinShotImport leadId={lead} apiParam={params.get('api')} />
  return <InvestorPrepPage />
}

export default function PrepPage() {
  return (
    <Suspense fallback={null}>
      <PrepRouter />
    </Suspense>
  )
}
