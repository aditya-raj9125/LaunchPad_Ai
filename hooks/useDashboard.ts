'use client';

import { useState, useCallback } from 'react';

// Types matching the backend dashboard types
export interface DashboardSnapshot {
  id: string;
  userId: string;
  snapshotId: string;
  version: number;
  businessOverview: BusinessOverview | null;
  timeline: TimelineView | null;
  todos: TodoList | null;
  documents: DocumentsChecklist | null;
  complianceScore: ComplianceScore | null;
  chatSummary: ChatSummary | null;
  riskHeatmap: RiskHeatmap | null;
  generatedAt: string;
  lastSyncedAt?: string;
  artifactsUsed: string[];
  changesSinceLastSync: ChangeLog | null;
}

export interface BusinessOverview {
  businessName: string;
  businessType: string;
  location: {
    state: string;
    city: string;
  };
  currentStage: 'idea' | 'planning' | 'registration' | 'operational' | 'scaling';
  keyMetrics: {
    estimatedTurnover?: number;
    employeeCount?: number;
    targetPlatforms: string[];
    productCategories: string[];
  };
  businessCharacteristics: {
    sellsFood: boolean;
    onlineDelivery: boolean;
    hasPhysicalStore: boolean;
  };
  extractedAt: string;
}

export interface TimelineView {
  totalWeeks: number;
  currentWeek: number;
  phases: TimelinePhase[];
  milestones: Milestone[];
  overallProgress: number;
}

export interface TimelinePhase {
  id: string;
  name: string;
  weekStart: number;
  weekEnd: number;
  status: 'not_started' | 'in_progress' | 'completed' | 'blocked';
  tasks: TimelineTask[];
}

export interface TimelineTask {
  id: string;
  name: string;
  description?: string;
  week: number;
  status: 'pending' | 'in_progress' | 'completed' | 'blocked';
  dependencies?: string[];
  estimatedCost?: number;
  priority: 'low' | 'medium' | 'high' | 'critical';
}

export interface Milestone {
  id: string;
  name: string;
  week: number;
  status: 'pending' | 'achieved' | 'missed';
  achievedAt?: string;
}

export interface TodoList {
  items: TodoItem[];
  totalCount: number;
  completedCount: number;
  pendingCount: number;
  overdueCount: number;
  completionPercentage: number;
}

export interface TodoItem {
  id: string;
  title: string;
  description?: string;
  category: 'document' | 'registration' | 'compliance' | 'platform' | 'other';
  priority: 'low' | 'medium' | 'high' | 'critical';
  status: 'pending' | 'in_progress' | 'completed' | 'blocked';
  dueDate?: string;
  completedAt?: string;
  relatedCompliance?: string;
  estimatedTime?: string;
  extractedFrom: string;
}

export interface DocumentsChecklist {
  categories: DocumentCategory[];
  totalRequired: number;
  totalUploaded: number;
  totalVerified: number;
  completionPercentage: number;
}

export interface DocumentCategory {
  name: string;
  documents: DocumentStatus[];
  completionPercentage: number;
}

export interface DocumentStatus {
  id: string;
  name: string;
  type: string;
  isRequired: boolean;
  status: 'not_uploaded' | 'uploaded' | 'verified' | 'rejected';
  uploadedAt?: string;
  verifiedAt?: string;
  requiredFor: string[];
  notes?: string;
}

export interface ComplianceScore {
  score: number;
  maxScore: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  factors: ScoreFactor[];
  trend: 'improving' | 'stable' | 'declining';
  previousScore?: number;
  recommendations: string[];
  calculatedAt: string;
}

export interface ScoreFactor {
  name: string;
  score: number;
  maxScore: number;
  weight: number;
  description: string;
}

export interface ChatSummary {
  keyDecisions: Decision[];
  actionItems: ActionItem[];
  blockers: Blocker[];
  insights: string[];
  conversationHighlights: string[];
  generatedAt: string;
}

export interface Decision {
  id: string;
  description: string;
  madeAt: string;
  impact: 'low' | 'medium' | 'high';
  relatedTopic: string;
}

export interface ActionItem {
  id: string;
  description: string;
  priority: 'low' | 'medium' | 'high';
  suggestedDeadline?: string;
  status: 'pending' | 'in_progress' | 'completed';
}

export interface Blocker {
  id: string;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  suggestedResolution?: string;
  identifiedAt: string;
}

export interface RiskHeatmap {
  overallRiskLevel: 'low' | 'medium' | 'high' | 'critical';
  categories: RiskCategory[];
  topRisks: Risk[];
  mitigationProgress: number;
}

export interface RiskCategory {
  name: string;
  level: 'low' | 'medium' | 'high' | 'critical';
  riskCount: number;
  description: string;
}

export interface Risk {
  id: string;
  category: string;
  description: string;
  level: 'low' | 'medium' | 'high' | 'critical';
  likelihood: number;
  impact: number;
  mitigation?: string;
  status: 'identified' | 'mitigating' | 'mitigated' | 'accepted';
}

export interface ChangeLog {
  lastSyncedAt: string;
  currentSyncAt: string;
  changes: Change[];
  summary: string;
}

export interface Change {
  type: 'added' | 'modified' | 'removed';
  category: string;
  description: string;
  timestamp: string;
}

export interface SyncStatus {
  lastSyncedAt: string | null;
  pendingArtifacts: number;
  totalArtifacts: number;
  syncRecommended: boolean;
}

// Dashboard API response types
export interface DashboardResponse {
  success: boolean;
  data?: {
    hasSnapshot: boolean;
    snapshot?: DashboardSnapshot;
    message?: string;
  };
  error?: string;
}

export interface SyncResponse {
  success: boolean;
  data?: {
    snapshot: DashboardSnapshot;
    snapshotId: string;
    syncDuration: number;
    artifactsProcessed: number;
    changes: ChangeLog | null;
  };
  error?: string;
}

// Hook for dashboard data management
export function useDashboard() {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);

  // Backend API URL
  const API_BASE = 'http://localhost:5000';

  // Fetch latest dashboard
  const fetchDashboard = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(`${API_BASE}/api/dashboard`, {
        credentials: 'include',
      });

      const data: DashboardResponse = await response.json();

      if (data.success && data.data?.hasSnapshot && data.data.snapshot) {
        setSnapshot(data.data.snapshot);
      } else if (data.success && !data.data?.hasSnapshot) {
        setSnapshot(null);
      } else {
        setError(data.error || 'Failed to fetch dashboard');
      }
    } catch (err: any) {
      setError(err.message || 'Network error');
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Sync dashboard (triggered by button)
  const syncDashboard = useCallback(async (sessionId?: string, forceFullSync = false) => {
    setIsSyncing(true);
    setError(null);

    try {
      const response = await fetch(`${API_BASE}/api/dashboard/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ sessionId, forceFullSync }),
      });

      const data: SyncResponse = await response.json();

      if (data.success && data.data?.snapshot) {
        setSnapshot(data.data.snapshot);
        return { success: true, changes: data.data.changes };
      } else {
        setError(data.error || 'Sync failed');
        return { success: false, error: data.error };
      }
    } catch (err: any) {
      const errorMsg = err.message || 'Network error';
      setError(errorMsg);
      return { success: false, error: errorMsg };
    } finally {
      setIsSyncing(false);
    }
  }, []);

  // Fetch sync status
  const fetchSyncStatus = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}/api/dashboard/sync-status`, {
        credentials: 'include',
      });

      const data = await response.json();

      if (data.success) {
        setSyncStatus(data.data);
      }
    } catch (err) {
      console.error('Failed to fetch sync status:', err);
    }
  }, []);

  // Complete a todo item
  const completeTodo = useCallback(async (todoId: string) => {
    try {
      const response = await fetch(`${API_BASE}/api/dashboard/todos/${todoId}/complete`, {
        method: 'POST',
        credentials: 'include',
      });

      const data = await response.json();

      if (data.success && snapshot) {
        // Update local state
        const updatedTodos = { ...snapshot.todos } as TodoList;
        const todoIndex = updatedTodos.items.findIndex(t => t.id === todoId);
        
        if (todoIndex !== -1) {
          updatedTodos.items[todoIndex].status = 'completed';
          updatedTodos.items[todoIndex].completedAt = new Date().toISOString();
          updatedTodos.completedCount++;
          updatedTodos.completionPercentage = Math.round(
            (updatedTodos.completedCount / updatedTodos.totalCount) * 100
          );

          setSnapshot({ ...snapshot, todos: updatedTodos });
        }

        return { success: true };
      }

      return { success: false, error: data.error };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }, [snapshot]);

  return {
    snapshot,
    isLoading,
    isSyncing,
    error,
    syncStatus,
    fetchDashboard,
    syncDashboard,
    fetchSyncStatus,
    completeTodo,
  };
}

export default useDashboard;
