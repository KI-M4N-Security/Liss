-- Liss Supabase Schema
-- Run this whole file in the Supabase SQL Editor. It is idempotent: safe to re-run on a fresh
-- project or on an existing one (it only adds what's missing).

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "vector";

-- Storage bucket for uploaded Founder Brain documents
INSERT INTO storage.buckets (id, name, public)
VALUES ('documents', 'documents', false)
ON CONFLICT (id) DO NOTHING;

-- Profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  company_name TEXT,
  company_stage TEXT CHECK (company_stage IN ('pre-seed', 'seed', 'series-a', 'series-b', 'growth')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Documents (Founder Brain)
CREATE TABLE IF NOT EXISTS public.documents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  type TEXT CHECK (type IN ('deck', 'metrics', 'notes', 'market_research', 'other')),
  storage_path TEXT,
  status TEXT DEFAULT 'processing' CHECK (status IN ('processing', 'ready', 'error')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Document chunks with embeddings
CREATE TABLE IF NOT EXISTS public.document_chunks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id UUID REFERENCES public.documents(id) ON DELETE CASCADE,
  content TEXT,
  embedding vector(1536),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Calls
CREATE TABLE IF NOT EXISTS public.calls (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  investor_name TEXT,
  investor_firm TEXT,
  status TEXT DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'completed')),
  duration_seconds INTEGER,
  recorded BOOLEAN DEFAULT FALSE,
  summary TEXT,
  transcript TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Call questions detected
CREATE TABLE IF NOT EXISTS public.call_questions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  call_id UUID REFERENCES public.calls(id) ON DELETE CASCADE,
  question_text TEXT,
  detected_at TIMESTAMPTZ DEFAULT NOW(),
  category TEXT CHECK (category IN ('defensibility', 'traction', 'team', 'market', 'product', 'financials', 'competition', 'business_model', 'fundraising', 'other')),
  suggested_answer TEXT,
  evidence JSONB DEFAULT '[]',
  red_flags JSONB DEFAULT '[]',
  risk_level TEXT CHECK (risk_level IN ('low', 'medium', 'high'))
);

-- Call actions (follow-ups)
CREATE TABLE IF NOT EXISTS public.call_actions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  call_id UUID REFERENCES public.calls(id) ON DELETE CASCADE,
  type TEXT CHECK (type IN ('follow_up_email', 'objection', 'promised_material', 'crm_update')),
  content TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'completed')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Investor CRM
CREATE TABLE IF NOT EXISTS public.investor_crm (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  investor_name TEXT,
  investor_firm TEXT,
  status TEXT CHECK (status IN ('warm', 'skeptical', 'ask_again', 'send_data_room', 'passed', 'invested')),
  notes TEXT,
  meeting_date TIMESTAMPTZ,
  follow_up_date TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, investor_name, investor_firm)
);

-- Answer Bank (pre-written answers to common questions)
CREATE TABLE IF NOT EXISTS public.answer_bank (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  category TEXT CHECK (category IN ('defensibility', 'traction', 'team', 'market', 'product', 'financials', 'competition', 'business_model', 'fundraising', 'other')),
  short_answer TEXT DEFAULT '',
  strong_answer TEXT DEFAULT '',
  follow_up_question TEXT DEFAULT '',
  red_flags JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, question)
);

-- Migration helper
ALTER TABLE public.calls ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Enable RLS
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.call_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.call_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.investor_crm ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answer_bank ENABLE ROW LEVEL SECURITY;

-- RLS Policies
DROP POLICY IF EXISTS "Users read own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users read own documents" ON public.documents;
DROP POLICY IF EXISTS "Users insert own documents" ON public.documents;
DROP POLICY IF EXISTS "Users update own documents" ON public.documents;
DROP POLICY IF EXISTS "Users delete own documents" ON public.documents;
DROP POLICY IF EXISTS "Users read own chunks" ON public.document_chunks;
DROP POLICY IF EXISTS "Users insert chunks" ON public.document_chunks;
DROP POLICY IF EXISTS "Users delete own chunks" ON public.document_chunks;
DROP POLICY IF EXISTS "Users read own calls" ON public.calls;
DROP POLICY IF EXISTS "Users insert own calls" ON public.calls;
DROP POLICY IF EXISTS "Users update own calls" ON public.calls;
DROP POLICY IF EXISTS "Users delete own calls" ON public.calls;
DROP POLICY IF EXISTS "Users read own questions" ON public.call_questions;
DROP POLICY IF EXISTS "Users insert own questions" ON public.call_questions;
DROP POLICY IF EXISTS "Users read own actions" ON public.call_actions;
DROP POLICY IF EXISTS "Users insert own actions" ON public.call_actions;
DROP POLICY IF EXISTS "Users update own actions" ON public.call_actions;
DROP POLICY IF EXISTS "Users read own crm" ON public.investor_crm;
DROP POLICY IF EXISTS "Users insert own crm" ON public.investor_crm;
DROP POLICY IF EXISTS "Users update own crm" ON public.investor_crm;
DROP POLICY IF EXISTS "Users read own answer_bank" ON public.answer_bank;
DROP POLICY IF EXISTS "Users insert own answer_bank" ON public.answer_bank;
DROP POLICY IF EXISTS "Users update own answer_bank" ON public.answer_bank;
DROP POLICY IF EXISTS "Users delete own answer_bank" ON public.answer_bank;
DROP POLICY IF EXISTS "Users read own document files" ON storage.objects;
DROP POLICY IF EXISTS "Users upload own document files" ON storage.objects;
DROP POLICY IF EXISTS "Users update own document files" ON storage.objects;
DROP POLICY IF EXISTS "Users delete own document files" ON storage.objects;

CREATE POLICY "Users read own profile" ON public.profiles
  FOR SELECT USING ((select auth.uid()) = id);

CREATE POLICY "Users insert own profile" ON public.profiles
  FOR INSERT WITH CHECK ((select auth.uid()) = id);

CREATE POLICY "Users update own profile" ON public.profiles
  FOR UPDATE USING ((select auth.uid()) = id);

CREATE POLICY "Users read own documents" ON public.documents
  FOR SELECT USING ((select auth.uid()) = user_id);

CREATE POLICY "Users insert own documents" ON public.documents
  FOR INSERT WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users update own documents" ON public.documents
  FOR UPDATE USING ((select auth.uid()) = user_id);

CREATE POLICY "Users delete own documents" ON public.documents
  FOR DELETE USING ((select auth.uid()) = user_id);

CREATE POLICY "Users read own chunks" ON public.document_chunks
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.documents
      WHERE documents.id = document_chunks.document_id
      AND documents.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Users insert chunks" ON public.document_chunks
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.documents
      WHERE documents.id = document_chunks.document_id
      AND documents.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Users delete own chunks" ON public.document_chunks
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM public.documents
      WHERE documents.id = document_chunks.document_id
      AND documents.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Users read own calls" ON public.calls
  FOR SELECT USING ((select auth.uid()) = user_id);

CREATE POLICY "Users insert own calls" ON public.calls
  FOR INSERT WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users update own calls" ON public.calls
  FOR UPDATE USING ((select auth.uid()) = user_id);

CREATE POLICY "Users delete own calls" ON public.calls
  FOR DELETE USING ((select auth.uid()) = user_id);

CREATE POLICY "Users read own questions" ON public.call_questions
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.calls
      WHERE calls.id = call_questions.call_id
      AND calls.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Users insert own questions" ON public.call_questions
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.calls
      WHERE calls.id = call_questions.call_id
      AND calls.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Users read own actions" ON public.call_actions
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.calls
      WHERE calls.id = call_actions.call_id
      AND calls.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Users insert own actions" ON public.call_actions
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.calls
      WHERE calls.id = call_actions.call_id
      AND calls.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Users update own actions" ON public.call_actions
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.calls
      WHERE calls.id = call_actions.call_id
      AND calls.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Users read own crm" ON public.investor_crm
  FOR SELECT USING ((select auth.uid()) = user_id);

CREATE POLICY "Users insert own crm" ON public.investor_crm
  FOR INSERT WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users update own crm" ON public.investor_crm
  FOR UPDATE USING ((select auth.uid()) = user_id);

CREATE POLICY "Users read own document files" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'documents'
    AND (select auth.uid())::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users upload own document files" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'documents'
    AND (select auth.uid())::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users update own document files" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'documents'
    AND (select auth.uid())::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users delete own document files" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'documents'
    AND (select auth.uid())::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users read own answer_bank" ON public.answer_bank
  FOR SELECT USING ((select auth.uid()) = user_id);

CREATE POLICY "Users insert own answer_bank" ON public.answer_bank
  FOR INSERT WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users update own answer_bank" ON public.answer_bank
  FOR UPDATE USING ((select auth.uid()) = user_id);

CREATE POLICY "Users delete own answer_bank" ON public.answer_bank
  FOR DELETE USING ((select auth.uid()) = user_id);

-- Vector search function
CREATE OR REPLACE FUNCTION match_documents(
  query_embedding vector(1536),
  match_threshold float,
  match_count int,
  p_user_id uuid
)
RETURNS TABLE (
  id uuid,
  content text,
  document_id uuid,
  document_title text,
  similarity float
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    dc.id,
    dc.content,
    dc.document_id,
    d.title,
    1 - (dc.embedding <=> query_embedding) AS similarity
  FROM document_chunks dc
  JOIN documents d ON d.id = dc.document_id
  WHERE d.user_id = p_user_id
    AND 1 - (dc.embedding <=> query_embedding) > match_threshold
  ORDER BY dc.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, email)
  VALUES (new.id, new.email);
  RETURN new;
END;
$$;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ===========================================================================
-- Sales Copilot migration (additive, idempotent). Re-run this file to apply.
-- Generalizes the investor schema into a multi-mode sales tool without data loss.
-- ===========================================================================

-- Meeting context on calls (investor_name/investor_firm kept; reused as prospect/business contact).
ALTER TABLE public.calls ADD COLUMN IF NOT EXISTS meeting_type  TEXT;      -- 'validar' | 'brief' | 'cierre' | 'investor'
ALTER TABLE public.calls ADD COLUMN IF NOT EXISTS business_name TEXT;
ALTER TABLE public.calls ADD COLUMN IF NOT EXISTS business_type TEXT;
ALTER TABLE public.calls ADD COLUMN IF NOT EXISTS preview_url   TEXT;
ALTER TABLE public.calls ADD COLUMN IF NOT EXISTS intake        JSONB DEFAULT '{}';   -- brief mode intake fields
ALTER TABLE public.calls ADD COLUMN IF NOT EXISTS objectives    JSONB DEFAULT '[]';   -- covered objective ids
ALTER TABLE public.calls ADD COLUMN IF NOT EXISTS recap         JSONB DEFAULT '{}';   -- mode-specific recap artifact

-- A detected item can now be a question, an objection, or a buying signal.
ALTER TABLE public.call_questions ADD COLUMN IF NOT EXISTS item_type TEXT DEFAULT 'question';

-- Sales modes use new category ids (precio, confianza, ...). The original CHECK
-- constraints only allowed investor categories and would reject sales inserts — drop them.
-- (Default Postgres inline-constraint names: <table>_<column>_check.)
ALTER TABLE public.call_questions DROP CONSTRAINT IF EXISTS call_questions_category_check;
ALTER TABLE public.answer_bank    DROP CONSTRAINT IF EXISTS answer_bank_category_check;

-- CRM status is also broadened for sales outcomes; drop the investor-only CHECK.
ALTER TABLE public.investor_crm   DROP CONSTRAINT IF EXISTS investor_crm_status_check;

-- ===========================================================================
-- Sales Copilot v2: cloud sync for client dossiers, solutions catalog and business profile.
-- Each row is the app's own JSON document; the client merges by updated_at (newest wins).
-- Deletions are soft (deleted = true) so they propagate to every device.
-- ===========================================================================
CREATE TABLE IF NOT EXISTS public.sales_clients (
  user_id    UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  id         TEXT NOT NULL,
  data       JSONB NOT NULL,
  deleted    BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, id)
);

CREATE TABLE IF NOT EXISTS public.sales_settings (
  user_id          UUID PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  business_profile JSONB,
  solutions        JSONB,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.sales_clients  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Own sales clients" ON public.sales_clients;
DROP POLICY IF EXISTS "Own sales settings" ON public.sales_settings;

CREATE POLICY "Own sales clients" ON public.sales_clients
  FOR ALL USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Own sales settings" ON public.sales_settings
  FOR ALL USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
