/**
 * Dashboard Types & Interfaces
 * For the Interactive AI-Generated Dashboard System
 */

// ============================================
// CHAT ARTIFACTS (Stored during conversations)
// ============================================

export type ArtifactType = 
  | 'timeline'
  | 'documents' 
  | 'compliance'
  | 'decision'
  | 'business_profile'
  | 'cost_estimate'
  | 'platform_onboarding'
  | 'risk_assessment';

export interface ChatArtifact {
  id: string;
  userId: string;
  sessionId: string;
  type: ArtifactType;
  data: Record<string, any>;
  agentSource: string;
  messageId?: string; // Link to the message that generated this
  createdAt: Date;
  updatedAt: Date;
}

// ============================================
// DASHBOARD SNAPSHOT (Generated on Sync)
// ============================================

export interface DashboardSnapshot {
  id: string;
  userId: string;
  snapshotId: string;
  version: number;
  
  // Business Overview
  businessOverview: BusinessOverview;
  
  // Timeline View
  timeline: TimelineView;
  
  // To-Do List
  todos: TodoList;
  
  // Documents Checklist
  documents: DocumentsChecklist;
  
  // Compliance Score
  complianceScore: ComplianceScore;
  
  // Chat Summary
  chatSummary: ChatSummary;
  
  // Risk Assessment
  riskHeatmap: RiskHeatmap;
  
  // Metadata
  generatedAt: Date;
  lastSyncedAt: Date;
  artifactsUsed: string[]; // IDs of artifacts that were used
  changesSinceLastSync?: ChangeLog[];
}

// ============================================
// BUSINESS OVERVIEW
// ============================================

export interface BusinessOverview {
  businessName?: string;
  businessType?: string;
  businessIdea?: string;
  structure: 'Proprietorship' | 'Partnership' | 'LLP' | 'Pvt Ltd' | 'Public Ltd' | 'Not Set';
  location: {
    state?: string;
    city?: string;
    fullAddress?: string;
  };
  currentPhase: BusinessPhase;
  targetPlatforms: string[];
  industry?: string;
  annualTurnover?: number;
  employeeCount?: number;
  registrationStatus: 'not_started' | 'in_progress' | 'completed';
}

export type BusinessPhase = 
  | 'idea_stage'
  | 'planning'
  | 'registration'
  | 'compliance_pending'
  | 'operational'
  | 'scaling';

// ============================================
// TIMELINE VIEW
// ============================================

export interface TimelineView {
  totalWeeks: number;
  currentWeek: number;
  items: TimelineTask[];
  parallelTracks: ParallelTrack[];
}

export interface TimelineTask {
  id: string;
  title: string;
  description?: string;
  week: number;
  estimatedDays: number;
  status: 'not_started' | 'in_progress' | 'completed' | 'blocked' | 'skipped';
  category: 'compliance' | 'platform' | 'documentation' | 'registration' | 'other';
  dependencies: string[];
  authority?: string;
  priority: 'high' | 'medium' | 'low';
  startDate?: Date;
  endDate?: Date;
  completedAt?: Date;
  notes?: string;
}

export interface ParallelTrack {
  name: string;
  taskIds: string[];
  canRunSimultaneously: boolean;
}

// ============================================
// TO-DO LIST
// ============================================

export interface TodoList {
  items: TodoItem[];
  completedCount: number;
  totalCount: number;
  completionPercentage: number;
  lastUpdated: Date;
}

export interface TodoItem {
  id: string;
  title: string;
  description?: string;
  category: TodoCategory;
  priority: 'high' | 'medium' | 'low';
  status: 'pending' | 'in_progress' | 'completed' | 'blocked';
  dueDate?: Date;
  completedAt?: Date;
  source: 'timeline' | 'compliance' | 'user' | 'ai_suggested';
  relatedComplianceId?: string;
  relatedDocumentId?: string;
  blockedBy?: string[];
  notes?: string;
}

export type TodoCategory = 
  | 'registration'
  | 'documentation'
  | 'compliance'
  | 'platform'
  | 'payment'
  | 'verification'
  | 'other';

// ============================================
// DOCUMENTS CHECKLIST
// ============================================

export interface DocumentsChecklist {
  required: DocumentChecklistItem[];
  uploaded: DocumentChecklistItem[];
  missing: DocumentChecklistItem[];
  reusable: DocumentChecklistItem[];
  totalRequired: number;
  totalUploaded: number;
  completionPercentage: number;
}

export interface DocumentChecklistItem {
  id: string;
  documentType: string;
  displayName: string;
  category: 'identity' | 'address' | 'business' | 'financial' | 'license' | 'other';
  status: 'not_uploaded' | 'uploaded' | 'verified' | 'rejected' | 'expired';
  isRequired: boolean;
  requiredFor: string[]; // Compliance names
  uploadedAt?: Date;
  verifiedAt?: Date;
  expiryDate?: Date;
  fileUrl?: string;
  notes?: string;
  reusableFor?: string[]; // Other compliances it can be used for
}

// ============================================
// COMPLIANCE SCORE
// ============================================

export interface ComplianceScore {
  score: number; // 0-100
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  breakdown: ComplianceScoreBreakdown;
  factors: ComplianceScoreFactor[];
  trend: 'improving' | 'stable' | 'declining';
  lastCalculated: Date;
}

export interface ComplianceScoreBreakdown {
  tasksCompleted: number;
  tasksTotal: number;
  documentsUploaded: number;
  documentsRequired: number;
  mandatoryCompleted: number;
  mandatoryTotal: number;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
}

export interface ComplianceScoreFactor {
  factor: string;
  impact: 'positive' | 'negative' | 'neutral';
  points: number;
  description: string;
  recommendation?: string;
}

// ============================================
// CHAT SUMMARY (AI-Generated)
// ============================================

export interface ChatSummary {
  overview: string;
  keyDecisions: Decision[];
  currentBlockers: Blocker[];
  nextSteps: NextStep[];
  importantDates: ImportantDate[];
  conversationHighlights: string[];
  totalMessages: number;
  totalSessions: number;
  generatedAt: Date;
}

export interface Decision {
  id: string;
  decision: string;
  madeAt: Date;
  context?: string;
  impactedAreas: string[];
}

export interface Blocker {
  id: string;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  suggestedResolution?: string;
  relatedTo?: string;
}

export interface NextStep {
  id: string;
  step: string;
  priority: 'high' | 'medium' | 'low';
  estimatedTime?: string;
  requiredAction?: string;
}

export interface ImportantDate {
  date: Date;
  description: string;
  type: 'deadline' | 'reminder' | 'milestone' | 'renewal';
  relatedTo?: string;
}

// ============================================
// RISK HEATMAP
// ============================================

export interface RiskHeatmap {
  overallRisk: 'low' | 'medium' | 'high' | 'critical';
  categories: RiskCategory[];
  topRisks: RiskItem[];
  mitigationSuggestions: string[];
}

export interface RiskCategory {
  name: string;
  level: 'low' | 'medium' | 'high' | 'critical';
  score: number; // 0-100
  description: string;
}

export interface RiskItem {
  id: string;
  title: string;
  category: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  likelihood: 'unlikely' | 'possible' | 'likely' | 'certain';
  impact: string;
  mitigation?: string;
  deadline?: Date;
}

// ============================================
// CHANGE LOG (What changed since last sync)
// ============================================

export interface ChangeLog {
  changeType: 'added' | 'updated' | 'removed' | 'completed';
  category: 'business' | 'timeline' | 'todo' | 'document' | 'compliance' | 'decision';
  description: string;
  timestamp: Date;
  previousValue?: any;
  newValue?: any;
}

// ============================================
// SYNC STATUS & METADATA
// ============================================

export interface SyncStatus {
  userId: string;
  lastSyncedAt: Date | null;
  pendingArtifacts: number;
  syncInProgress: boolean;
  lastSyncDuration?: number; // milliseconds
  error?: string;
}

export interface DashboardSyncRequest {
  userId: string;
  sessionId?: string;
  forceFullSync?: boolean;
}

export interface DashboardSyncResponse {
  success: boolean;
  snapshotId: string;
  snapshot: DashboardSnapshot;
  syncDuration: number;
  artifactsProcessed: number;
  changes: ChangeLog[];
  error?: string;
}

// ============================================
// EXPORT OPTIONS
// ============================================

export interface DashboardExportOptions {
  format: 'pdf' | 'json' | 'csv';
  sections: ('overview' | 'timeline' | 'todos' | 'documents' | 'compliance' | 'summary' | 'risks')[];
  includeCharts: boolean;
  includeRecommendations: boolean;
}
