-- TimeLog Database Schema
-- Run this in Supabase SQL Editor: https://supabase.com/dashboard/project/YOUR_PROJECT/sql

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ─── USERS ────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id                  UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name                VARCHAR(255) NOT NULL,
  email               VARCHAR(255) UNIQUE NOT NULL,
  role                TEXT NOT NULL DEFAULT 'engineer' CHECK (role IN ('engineer', 'manager', 'admin')),
  manager_id          UUID REFERENCES users(id),
  daily_target_hours  DECIMAL(4,1) NOT NULL DEFAULT 8.0,
  jira_worklog_enabled BOOLEAN DEFAULT false,
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

-- ─── TIME ENTRIES ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS time_entries (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entry_date    DATE NOT NULL,
  description   TEXT NOT NULL,
  category      TEXT NOT NULL CHECK (category IN ('development', 'meeting', 'code_review', 'support', 'admin', 'planning')),
  hours         DECIMAL(4,1) NOT NULL CHECK (hours > 0 AND hours <= 24),
  jira_ref      VARCHAR(50),
  bitbucket_ref VARCHAR(100),
  source        TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'jira_suggest', 'bitbucket_suggest')),
  notes         TEXT,
  start_time    TIME,                -- optional timestamp for calendar display
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

-- ─── WEEKLY SUBMISSIONS ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS weekly_submissions (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week_start_date DATE NOT NULL,  -- always Monday
  status          TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'approved', 'revision_requested')),
  submitted_at    TIMESTAMPTZ,
  approved_by     UUID REFERENCES users(id),
  approved_at     TIMESTAMPTZ,
  total_hours     DECIMAL(5,1) DEFAULT 0,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, week_start_date)
);

-- ─── LEARNING ENTRIES ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS learning_entries (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entry_date  DATE NOT NULL,
  content     TEXT NOT NULL,
  tags        TEXT[] DEFAULT '{}',
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ─── INTEGRATION TOKENS ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS integration_tokens (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider      TEXT NOT NULL CHECK (provider IN ('jira', 'bitbucket')),
  access_token  TEXT NOT NULL,
  refresh_token TEXT,
  expires_at    TIMESTAMPTZ,
  updated_at    TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, provider)
);

-- ─── INDEXES ──────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_time_entries_user_date ON time_entries(user_id, entry_date);
CREATE INDEX IF NOT EXISTS idx_weekly_submissions_user_week ON weekly_submissions(user_id, week_start_date);
CREATE INDEX IF NOT EXISTS idx_learning_entries_user_date ON learning_entries(user_id, entry_date);

-- ─── AUTO UPDATE updated_at ───────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_time_entries_updated_at
  BEFORE UPDATE ON time_entries
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ─── ROW LEVEL SECURITY ───────────────────────────────────────────────────────
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE time_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE weekly_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE integration_tokens ENABLE ROW LEVEL SECURITY;

-- Users: see own row; managers see their direct reports
CREATE POLICY "users_select" ON users FOR SELECT
  USING (auth.uid() = id OR manager_id = auth.uid());

CREATE POLICY "users_update_own" ON users FOR UPDATE
  USING (auth.uid() = id);

CREATE POLICY "users_insert_own" ON users FOR INSERT
  WITH CHECK (auth.uid() = id);

-- Time entries: see own entries
CREATE POLICY "entries_select" ON time_entries FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "entries_insert" ON time_entries FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "entries_update" ON time_entries FOR UPDATE
  USING (user_id = auth.uid());

CREATE POLICY "entries_delete" ON time_entries FOR DELETE
  USING (user_id = auth.uid());

-- Weekly submissions: own data
CREATE POLICY "weeks_select" ON weekly_submissions FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "weeks_insert" ON weekly_submissions FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "weeks_update" ON weekly_submissions FOR UPDATE
  USING (user_id = auth.uid());

-- Learning: own data
CREATE POLICY "learning_all" ON learning_entries FOR ALL
  USING (user_id = auth.uid());

-- Tokens: own data only
CREATE POLICY "tokens_all" ON integration_tokens FOR ALL
  USING (user_id = auth.uid());

-- ─── NOTE ─────────────────────────────────────────────────────────────────────
-- The backend uses the SERVICE ROLE KEY which bypasses RLS.
-- RLS above applies to direct Supabase client calls from the frontend.
