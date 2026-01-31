-- ============================================
-- DASHBOARD SYSTEM TABLES MIGRATION
-- Run this SQL in your Supabase SQL Editor
-- ============================================

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Chat Artifacts table (stores structured data from conversations)
-- Note: user_id is TEXT to support both UUID users and "guest" users
CREATE TABLE IF NOT EXISTS chat_artifacts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id TEXT,
  session_id TEXT,
  type VARCHAR(50) NOT NULL CHECK (type IN ('timeline', 'documents', 'compliance', 'decision', 'business_profile', 'cost_estimate', 'platform_onboarding', 'risk_assessment')),
  data JSONB NOT NULL,
  agent_source VARCHAR(100) NOT NULL,
  message_id UUID,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Dashboard Snapshots table (versioned snapshots generated on sync)
-- Note: user_id is TEXT to support both UUID users and "guest" users
CREATE TABLE IF NOT EXISTS dashboard_snapshots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id TEXT NOT NULL,
  snapshot_id VARCHAR(100) NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  business_overview JSONB NOT NULL DEFAULT '{}',
  timeline JSONB NOT NULL DEFAULT '{}',
  todos JSONB NOT NULL DEFAULT '{}',
  documents JSONB NOT NULL DEFAULT '{}',
  compliance_score JSONB NOT NULL DEFAULT '{}',
  chat_summary JSONB NOT NULL DEFAULT '{}',
  risk_heatmap JSONB NOT NULL DEFAULT '{}',
  generated_at TIMESTAMP DEFAULT NOW(),
  last_synced_at TIMESTAMP DEFAULT NOW(),
  artifacts_used UUID[] DEFAULT ARRAY[]::UUID[],
  changes_since_last_sync JSONB DEFAULT '[]'
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_chat_artifacts_user_id ON chat_artifacts(user_id);
CREATE INDEX IF NOT EXISTS idx_chat_artifacts_session_id ON chat_artifacts(session_id);
CREATE INDEX IF NOT EXISTS idx_chat_artifacts_type ON chat_artifacts(type);
CREATE INDEX IF NOT EXISTS idx_dashboard_snapshots_user_id ON dashboard_snapshots(user_id);
CREATE INDEX IF NOT EXISTS idx_dashboard_snapshots_generated_at ON dashboard_snapshots(generated_at DESC);

-- Grant permissions if using RLS
ALTER TABLE chat_artifacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE dashboard_snapshots ENABLE ROW LEVEL SECURITY;

-- Policy for chat_artifacts - users can only see their own artifacts
CREATE POLICY "Users can view their own artifacts" ON chat_artifacts
  FOR SELECT USING (auth.uid()::text = user_id::text OR user_id IS NULL);

CREATE POLICY "Users can insert their own artifacts" ON chat_artifacts
  FOR INSERT WITH CHECK (auth.uid()::text = user_id::text OR user_id IS NULL);

-- Policy for dashboard_snapshots - users can only see their own snapshots
CREATE POLICY "Users can view their own snapshots" ON dashboard_snapshots
  FOR SELECT USING (auth.uid()::text = user_id::text OR user_id IS NULL);

CREATE POLICY "Users can insert their own snapshots" ON dashboard_snapshots
  FOR INSERT WITH CHECK (auth.uid()::text = user_id::text OR user_id IS NULL);

CREATE POLICY "Users can update their own snapshots" ON dashboard_snapshots
  FOR UPDATE USING (auth.uid()::text = user_id::text OR user_id IS NULL);

-- Service role bypass (for backend operations)
CREATE POLICY "Service role bypass artifacts" ON chat_artifacts
  FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Service role bypass snapshots" ON dashboard_snapshots
  FOR ALL USING (true) WITH CHECK (true);

COMMENT ON TABLE chat_artifacts IS 'Stores structured data extracted from chat conversations';
COMMENT ON TABLE dashboard_snapshots IS 'Stores versioned dashboard snapshots generated on user sync';
