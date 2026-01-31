// Intent Classification Enum
export enum Intent {
  GREETING = 'GREETING',
  DISCOVERY = 'DISCOVERY',
  PROFILE_UPDATE = 'PROFILE_UPDATE',
  COMPLIANCE_QUERY = 'COMPLIANCE_QUERY',
  DOCUMENT_UPLOAD = 'DOCUMENT_UPLOAD',
  DOCUMENT_QUERY = 'DOCUMENT_QUERY',
  PLATFORM_QUERY = 'PLATFORM_QUERY',
  COST_QUERY = 'COST_QUERY',
  TIMELINE_QUERY = 'TIMELINE_QUERY',
  STATUS_QUERY = 'STATUS_QUERY',
  EXPANSION = 'EXPANSION',
  GENERAL_CHAT = 'GENERAL_CHAT',
  UNKNOWN = 'UNKNOWN'
}

// Agent Types
export enum AgentType {
  MASTER = 'MASTER',
  DISCOVERY = 'DISCOVERY',
  PROFILE_BUILDER = 'PROFILE_BUILDER',
  RULE_ENGINE_INTERFACE = 'RULE_ENGINE_INTERFACE',
  COMPLIANCE_EXPLAINER = 'COMPLIANCE_EXPLAINER',
  TIMELINE_PLANNER = 'TIMELINE_PLANNER',
  PLATFORM_ONBOARDING = 'PLATFORM_ONBOARDING',
  COST_RISK = 'COST_RISK',
  DOCUMENT = 'DOCUMENT',
  NOTIFICATION = 'NOTIFICATION'
}

// Database Models
export interface User {
  id: string;
  email: string;
  name: string;
  phone?: string;
  created_at: Date;
  updated_at: Date;
}

export interface Session {
  id: string;
  user_id: string;
  started_at: Date;
  ended_at?: Date;
  is_active: boolean;
}

export interface Message {
  id: string;
  session_id: string;
  role: 'user' | 'assistant';
  content: string;
  agent_used?: AgentType;
  intent?: Intent;
  metadata?: Record<string, any>;
  timestamp: Date;
}

export interface BusinessProfile {
  id: string;
  user_id: string;
  business_name?: string;
  business_idea?: string;
  business_type?: string;
  state?: string;
  city?: string;
  annual_turnover?: number;
  employee_count?: number;
  sells_food?: boolean;
  online_delivery?: boolean;
  has_physical_store?: boolean;
  product_category?: string[];
  target_platforms?: string[];
  created_at: Date;
  updated_at: Date;
}

export interface Document {
  id: string;
  user_id: string;
  business_profile_id: string;
  document_type: string;
  file_name: string;
  file_path: string;
  file_size: number;
  mime_type: string;
  extracted_metadata?: Record<string, any>;
  compliance_relevance?: string[];
  uploaded_at: Date;
}

export interface ComplianceResult {
  id: string;
  business_profile_id: string;
  compliance_id: string;
  compliance_name: string;
  level: 'central' | 'state' | 'local';
  is_mandatory: boolean;
  status: 'pending' | 'in_progress' | 'completed' | 'not_applicable';
  documents_required: string[];
  estimated_cost?: number;
  estimated_timeline?: string;
  authority: string;
  created_at: Date;
  updated_at: Date;
}

// Rule Engine Types
export interface RuleCondition {
  field: string;
  operator: '>' | '<' | '=' | '>=' | '<=' | '!=' | 'includes' | 'exists';
  value: any;
}

export interface ComplianceRule {
  id: string;
  name: string;
  level: 'central' | 'state' | 'local';
  state?: string;
  city?: string;
  mandatory: boolean;
  conditions: RuleCondition[];
  documents_required: string[];
  estimated_cost: {
    min: number;
    max: number;
    currency: string;
  };
  estimated_timeline: string;
  penalty?: string;
  authority: string;
  authority_website?: string;
  description: string;
  steps?: string[];
  dependencies?: string[];
  source: string;
  last_verified: string;
}

// LLM Provider Types
export interface LLMResponse {
  content: string;
  provider: 'groq' | 'grok' | 'ollama';
  model: string;
  tokens_used?: number;
}

export interface LLMConfig {
  model: string;
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
}

// Agent Response Types
export interface AgentResponse {
  message: string;
  agent_used: AgentType;
  intent: Intent;
  metadata?: Record<string, any>;
  requires_followup?: boolean;
  next_suggested_action?: string;
}

export interface MasterAgentDecision {
  intent: Intent;
  selected_agent: AgentType;
  reasoning: string;
  context_summary?: string;
}

// Chat Context Types
export interface ChatContext {
  user_id: string;
  session_id: string;
  business_profile?: BusinessProfile;
  message_history: Message[];
  last_agent_used?: AgentType;
  last_intent?: Intent;
}

// API Request/Response Types
export interface ChatRequest {
  user_id: string;
  session_id?: string;
  message: string;
  metadata?: Record<string, any>;
}

export interface ChatResponse {
  session_id: string;
  message: string;
  agent_used: AgentType;
  intent: Intent;
  timestamp: Date;
  disclaimer?: string;
}

export interface DocumentUploadRequest {
  user_id: string;
  business_profile_id: string;
  file: any; // Express file upload
}

export interface ProfileUpdateRequest {
  user_id: string;
  updates: Partial<BusinessProfile>;
}

// ============================================
// DOCUMENT INTELLIGENCE SYSTEM TYPES
// ============================================

// Supported document types for classification
export enum DocumentType {
  AADHAAR_CARD = 'Aadhaar Card',
  PAN_CARD = 'PAN Card',
  PASSPORT = 'Passport',
  VOTER_ID = 'Voter ID',
  DRIVING_LICENSE = 'Driving License',
  BANK_STATEMENT = 'Bank Statement',
  CANCELLED_CHEQUE = 'Cancelled Cheque',
  RENT_AGREEMENT = 'Rent Agreement',
  ELECTRICITY_BILL = 'Electricity Bill',
  PROPERTY_TAX_RECEIPT = 'Property Tax Receipt',
  GST_CERTIFICATE = 'GST Certificate',
  FSSAI_LICENSE = 'FSSAI License',
  SHOP_ACT_LICENSE = 'Shop & Establishment License',
  TRADE_LICENSE = 'Trade License',
  FIRE_NOC = 'Fire Safety NOC',
  PARTNERSHIP_DEED = 'Partnership Deed',
  MOA_AOA = 'MOA/AOA',
  CERTIFICATE_OF_INCORPORATION = 'Certificate of Incorporation',
  BOARD_RESOLUTION = 'Board Resolution',
  PHOTOGRAPH = 'Photograph',
  UNKNOWN = 'Unknown Document'
}

// OCR Extraction Result
export interface OCRExtractionResult {
  rawText: string;
  confidence: number;
  pages: number;
  language?: string;
  processingTime?: number;
  error?: string;
}

// Document Classification Result
export interface DocumentClassificationResult {
  documentType: DocumentType;
  confidence: number;
  matchedPatterns: string[];
  suggestedAlternatives?: DocumentType[];
  requiresUserConfirmation: boolean;
}

// Document-Compliance Mapping
export interface DocumentComplianceMapping {
  document: DocumentType;
  usedFor: string[];
  notUsedFor: string[];
  category: 'identity' | 'address' | 'business' | 'financial' | 'license' | 'other';
  description: string;
}

// Document Explanation
export interface DocumentExplanation {
  documentType: DocumentType;
  whatItIs: string;
  primaryUse: string;
  complianceRelevance: string[];
  tips: string[];
  disclaimer: string;
}

// Uploaded Document Record
export interface UploadedDocument {
  id: string;
  userId: string;
  sessionId: string;
  originalFileName: string;
  originalFileUrl: string;
  mimeType: string;
  fileSize: number;
  extractedText: string;
  documentType: DocumentType;
  classification: DocumentClassificationResult;
  complianceMapping?: DocumentComplianceMapping;
  uploadedAt: Date;
  processedAt?: Date;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  error?: string;
}

// Document Query Context
export interface DocumentQueryContext {
  userId: string;
  sessionId: string;
  businessProfile?: BusinessProfile;
  uploadedDocuments: UploadedDocument[];
  chatHistory: Message[];
  requiredCompliances?: ComplianceResult[];
  currentQuery: string;
}

// Document Sub-Agent Response
export interface DocumentAgentResponse {
  success: boolean;
  documentId?: string;
  documentType?: DocumentType;
  classification?: DocumentClassificationResult;
  complianceMapping?: DocumentComplianceMapping;
  explanation?: string;
  missingDocuments?: string[];
  suggestions?: string[];
  disclaimer: string;
  error?: string;
}

// Document Processing Pipeline Result
export interface DocumentProcessingResult {
  extraction: OCRExtractionResult;
  classification: DocumentClassificationResult;
  complianceMapping: DocumentComplianceMapping;
  explanation: DocumentExplanation;
}

// Document Q&A Request
export interface DocumentQARequest {
  question: string;
  documentId?: string;
  context: DocumentQueryContext;
}

// Document Q&A Response
export interface DocumentQAResponse {
  answer: string;
  relevantDocuments: UploadedDocument[];
  compliancesAffected: string[];
  confidence: number;
  disclaimer: string;
}
