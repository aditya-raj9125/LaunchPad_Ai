import { Router, Request, Response } from 'express';
import llmProvider from '../utils/llmProvider';
import { masterAgent } from '../agents';
import { asyncHandler } from '../middleware';
import logger from '../utils/logger';
import supabase from '../database/supabase';

const router = Router();

/**
 * POST /api/debug/test-llm
 * Test LLM integration directly
 */
router.post('/test-llm', asyncHandler(async (req: Request, res: Response) => {
  const { message = "Hello, I want to start a business in India" } = req.body;

  try {
    logger.info('Testing LLM with message:', message);

    const systemPrompt = `You are a helpful AI assistant for Indian businesses. Provide clear, helpful advice about business registration, compliance, and growth opportunities.`;

    const response = await llmProvider.generateText(
      message,
      systemPrompt,
      { temperature: 0.7, max_tokens: 500 }
    );

    res.json({
      success: true,
      data: {
        message,
        llm_response: response.content,
        provider: response.provider,
        model: response.model,
        timestamp: new Date().toISOString()
      }
    });

  } catch (error: any) {
    logger.error('LLM test failed:', error);
    res.status(500).json({
      success: false,
      error: 'LLM test failed',
      message: error.message
    });
  }
}));

/**
 * POST /api/debug/test-agent
 * Test master agent directly
 */
router.post('/test-agent', asyncHandler(async (req: Request, res: Response) => {
  const { message = "Hello" } = req.body;

  try {
    logger.info('Testing Master Agent with message:', message);

    const mockContext = {
      user_id: 'test-user',
      session_id: 'test-session',
      message_history: [],
      business_profile: undefined,
      uploaded_documents: [],
      compliance_status: undefined,
      current_intent: undefined
    };

    const response = await masterAgent.processMessage(message, mockContext);

    res.json({
      success: true,
      data: {
        message,
        agent_response: response.reasoning,
        agent_used: response.selected_agent,
        intent: response.intent,
        context_summary: response.context_summary,
        timestamp: new Date().toISOString()
      }
    });

  } catch (error: any) {
    logger.error('Agent test failed:', error);
    res.status(500).json({
      success: false,
      error: 'Agent test failed',
      message: error.message
    });
  }
}));

/**
 * GET /api/debug/config
 * Show configuration status
 */
router.get('/config', asyncHandler(async (req: Request, res: Response) => {
  res.json({
    success: true,
    data: {
      groq_configured: !!process.env.GROQ_API_KEY,
      groq_url: process.env.GROQ_API_URL || 'https://api.groq.com/openai/v1',
      groq_model: process.env.GROQ_MODEL || 'llama-3.1-8b-instant',
      ollama_configured: !!process.env.OLLAMA_BASE_URL,
      supabase_configured: !!process.env.SUPABASE_URL && !!process.env.SUPABASE_SERVICE_ROLE_KEY,
      timestamp: new Date().toISOString()
    }
  });
}));

/**
 * POST /api/debug/run-migrations
 * Run database migrations for dashboard tables
 */
router.post('/run-migrations', asyncHandler(async (req: Request, res: Response) => {
  if (!supabase) {
    return res.status(500).json({
      success: false,
      error: 'Supabase not configured'
    });
  }

  try {
    logger.info('Running dashboard migrations...');

    // Create chat_artifacts table
    const { error: artifactsError } = await supabase.rpc('exec_sql', {
      sql: `
        CREATE TABLE IF NOT EXISTS chat_artifacts (
          id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
          user_id UUID,
          session_id UUID,
          type VARCHAR(50) NOT NULL,
          data JSONB NOT NULL,
          agent_source VARCHAR(100) NOT NULL,
          message_id UUID,
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        );
      `
    });

    // Create dashboard_snapshots table
    const { error: snapshotsError } = await supabase.rpc('exec_sql', {
      sql: `
        CREATE TABLE IF NOT EXISTS dashboard_snapshots (
          id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
          user_id UUID,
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
      `
    });

    // Try direct table creation using REST API
    // First check if tables exist
    const { data: artifactsCheck, error: checkError1 } = await supabase
      .from('chat_artifacts')
      .select('id')
      .limit(1);

    const { data: snapshotsCheck, error: checkError2 } = await supabase
      .from('dashboard_snapshots')
      .select('id')
      .limit(1);

    const results = {
      chat_artifacts: checkError1 ? `Error: ${checkError1.message}` : 'Table exists',
      dashboard_snapshots: checkError2 ? `Error: ${checkError2.message}` : 'Table exists'
    };

    res.json({
      success: true,
      message: 'Migration check completed. Please run SQL manually in Supabase if tables do not exist.',
      results,
      sql_to_run: `
-- Run this in Supabase SQL Editor:

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS chat_artifacts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID,
  session_id UUID,
  type VARCHAR(50) NOT NULL,
  data JSONB NOT NULL,
  agent_source VARCHAR(100) NOT NULL,
  message_id UUID,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dashboard_snapshots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID,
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

CREATE INDEX IF NOT EXISTS idx_chat_artifacts_user_id ON chat_artifacts(user_id);
CREATE INDEX IF NOT EXISTS idx_dashboard_snapshots_user_id ON dashboard_snapshots(user_id);
      `
    });

  } catch (error: any) {
    logger.error('Migration error:', error);
    res.status(500).json({
      success: false,
      error: 'Migration failed',
      message: error.message
    });
  }
}));

export default router;