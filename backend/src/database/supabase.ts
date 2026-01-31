import { createClient, SupabaseClient } from '@supabase/supabase-js';
import logger from '../utils/logger';

const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

let supabase: SupabaseClient | null = null;

if (!supabaseUrl || !supabaseKey) {
  logger.warn('Supabase credentials not configured. Database operations will be mocked.');
} else {
  supabase = createClient(supabaseUrl, supabaseKey);
}

export { supabase };

/**
 * Database schema SQL for Supabase
 * Run this in Supabase SQL Editor to create tables
 */
export const schemaSQL = `
-- Users table
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email VARCHAR(255) UNIQUE NOT NULL,
  name VARCHAR(255) NOT NULL,
  phone VARCHAR(20),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Sessions table
CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  started_at TIMESTAMP DEFAULT NOW(),
  ended_at TIMESTAMP,
  is_active BOOLEAN DEFAULT TRUE
);

-- Messages table
CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id UUID REFERENCES sessions(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  agent_used VARCHAR(50),
  intent VARCHAR(50),
  metadata JSONB,
  timestamp TIMESTAMP DEFAULT NOW()
);

-- Business profiles table
CREATE TABLE IF NOT EXISTS business_profiles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  business_name VARCHAR(255),
  business_idea TEXT,
  business_type VARCHAR(100),
  state VARCHAR(50),
  city VARCHAR(100),
  annual_turnover DECIMAL(15, 2),
  employee_count INTEGER,
  sells_food BOOLEAN DEFAULT FALSE,
  online_delivery BOOLEAN DEFAULT FALSE,
  has_physical_store BOOLEAN DEFAULT FALSE,
  product_category TEXT[],
  target_platforms TEXT[],
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Documents table
CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  business_profile_id UUID REFERENCES business_profiles(id) ON DELETE CASCADE,
  document_type VARCHAR(100) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_path VARCHAR(500) NOT NULL,
  file_size INTEGER,
  mime_type VARCHAR(100),
  extracted_metadata JSONB,
  compliance_relevance TEXT[],
  uploaded_at TIMESTAMP DEFAULT NOW()
);

-- Compliance results table
CREATE TABLE IF NOT EXISTS compliance_results (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_profile_id UUID REFERENCES business_profiles(id) ON DELETE CASCADE,
  compliance_id VARCHAR(100) NOT NULL,
  compliance_name VARCHAR(255) NOT NULL,
  level VARCHAR(20) CHECK (level IN ('central', 'state', 'local')),
  is_mandatory BOOLEAN DEFAULT FALSE,
  status VARCHAR(50) DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'not_applicable')),
  documents_required TEXT[],
  estimated_cost DECIMAL(10, 2),
  estimated_timeline VARCHAR(50),
  authority VARCHAR(255),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- ============================================
-- DASHBOARD SYSTEM TABLES
-- ============================================

-- Chat Artifacts table (stores structured data from conversations)
CREATE TABLE IF NOT EXISTS chat_artifacts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  session_id UUID REFERENCES sessions(id) ON DELETE CASCADE,
  type VARCHAR(50) NOT NULL CHECK (type IN ('timeline', 'documents', 'compliance', 'decision', 'business_profile', 'cost_estimate', 'platform_onboarding', 'risk_assessment')),
  data JSONB NOT NULL,
  agent_source VARCHAR(100) NOT NULL,
  message_id UUID REFERENCES messages(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Dashboard Snapshots table (versioned snapshots generated on sync)
CREATE TABLE IF NOT EXISTS dashboard_snapshots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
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
  artifacts_used UUID[] DEFAULT '{}',
  changes_since_last_sync JSONB DEFAULT '[]'
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_messages_session_id ON messages(session_id);
CREATE INDEX IF NOT EXISTS idx_business_profiles_user_id ON business_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_documents_user_id ON documents(user_id);
CREATE INDEX IF NOT EXISTS idx_compliance_results_profile_id ON compliance_results(business_profile_id);
CREATE INDEX IF NOT EXISTS idx_chat_artifacts_user_id ON chat_artifacts(user_id);
CREATE INDEX IF NOT EXISTS idx_chat_artifacts_session_id ON chat_artifacts(session_id);
CREATE INDEX IF NOT EXISTS idx_chat_artifacts_type ON chat_artifacts(type);
CREATE INDEX IF NOT EXISTS idx_dashboard_snapshots_user_id ON dashboard_snapshots(user_id);
CREATE INDEX IF NOT EXISTS idx_dashboard_snapshots_generated_at ON dashboard_snapshots(generated_at DESC);

-- Create updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Create triggers
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_business_profiles_updated_at BEFORE UPDATE ON business_profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_compliance_results_updated_at BEFORE UPDATE ON compliance_results
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
`;

export default supabase;
