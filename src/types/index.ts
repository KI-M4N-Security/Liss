export interface Profile {
  id: string
  email: string
  company_name: string | null
  company_stage: CompanyStage | null
  created_at: string
}

export type CompanyStage = 'pre-seed' | 'seed' | 'series-a' | 'series-b' | 'growth'

export interface Document {
  id: string
  user_id: string
  title: string
  type: DocumentType
  storage_path: string | null
  status: DocumentStatus
  created_at: string
}

export type DocumentType = 'deck' | 'metrics' | 'notes' | 'market_research' | 'other'
export type DocumentStatus = 'processing' | 'ready' | 'error'

export interface Call {
  id: string
  user_id: string
  investor_name: string | null
  investor_firm: string | null
  status: CallStatus
  duration_seconds: number | null
  recorded: boolean
  summary: string | null
  transcript: string | null
  created_at: string
}

export type CallStatus = 'scheduled' | 'live' | 'completed'

export type DetectedItemType = 'question' | 'objection' | 'signal'

export interface CallQuestion {
  id: string
  call_id: string
  question_text: string
  detected_at: string
  /** sales copilot: whether this was a question, objection, or buying signal */
  itemType?: DetectedItemType
  /** sales copilot: free-form category id from the active meeting mode */
  category: QuestionCategory | string | null
  suggested_answer: string | null
  strongAnswer: string | null
  followUpQuestion: string | null
  redFlags: string[]
  evidence: EvidenceItem[]
  risk_level: RiskLevel | null
}

export type QuestionCategory =
  | 'defensibility'
  | 'traction'
  | 'team'
  | 'market'
  | 'product'
  | 'financials'
  | 'competition'
  | 'business_model'
  | 'fundraising'
  | 'other'

export type RiskLevel = 'low' | 'medium' | 'high'

export interface EvidenceItem {
  source: string
  content: string
  document_id: string
}

export interface CallAction {
  id: string
  call_id: string
  type: ActionType
  content: string
  status: ActionStatus
  created_at: string
}

export type ActionType = 'follow_up_email' | 'objection' | 'promised_material' | 'crm_update'
export type ActionStatus = 'pending' | 'completed'

export interface Investor {
  id: string
  user_id: string
  investor_name: string
  investor_firm: string
  status: InvestorStatus
  notes: string | null
  meeting_date: string | null
  follow_up_date: string | null
  created_at: string
}

export type InvestorStatus =
  | 'warm'
  | 'skeptical'
  | 'ask_again'
  | 'send_data_room'
  | 'passed'
  | 'invested'

export interface LLMConfig {
  provider: 'openrouter' | 'openai' | 'anthropic'
  model: string
  apiKey: string
}

export interface PrepSession {
  id: string
  user_id: string
  investor_name: string
  investor_firm: string
  investor_profile: string
  questions: PrepQuestion[]
  created_at: string
}

export interface PrepQuestion {
  question: string
  category: QuestionCategory
  suggested_answer: string
  evidence: EvidenceItem[]
  difficulty: 'easy' | 'medium' | 'hard'
}

export interface AnswerBankItem {
  id: string
  user_id: string
  question: string
  category: QuestionCategory | null
  short_answer: string
  strong_answer: string
  follow_up_question: string
  red_flags: string[]
  created_at: string
  updated_at: string
}

export interface Message {
  role: 'user' | 'assistant' | 'system'
  content: string
}
