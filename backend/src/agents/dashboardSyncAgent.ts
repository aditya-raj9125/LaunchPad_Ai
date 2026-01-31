import { supabase } from '../database/supabase';
import llmProvider from '../utils/llmProvider';
import logger from '../utils/logger';
import localDashboardStore from '../services/localDashboardStore';
import {
  ChatArtifact,
  DashboardSnapshot,
  DashboardSyncRequest,
  DashboardSyncResponse,
  BusinessOverview,
  TimelineView,
  TimelineTask,
  TodoList,
  TodoItem,
  DocumentsChecklist,
  DocumentChecklistItem,
  ComplianceScore,
  ComplianceScoreFactor,
  ChatSummary,
  RiskHeatmap,
  RiskCategory,
  RiskItem,
  ChangeLog,
  BusinessPhase
} from '../types/dashboard';
import { Message, BusinessProfile, ComplianceResult } from '../types';
import { v4 as uuidv4 } from 'uuid';

/**
 * Dashboard Sync Agent
 * 
 * Responsibilities:
 * 1. Read all chat artifacts for a user
 * 2. Read chat history
 * 3. Aggregate structured data
 * 4. Call summarization AI
 * 5. Compute compliance score
 * 6. Save dashboard snapshot
 * 
 * CRITICAL RULES:
 * - Must NOT modify chat
 * - Must NOT invent data
 * - Only uses existing artifacts and chat history
 */
class DashboardSyncAgent {
  
  private readonly SUMMARY_SYSTEM_PROMPT = `You are an AI assistant that summarizes business compliance conversations.

Your task is to analyze chat history and provide a structured summary.

RULES:
1. ONLY extract information that is explicitly stated in the conversation
2. DO NOT make assumptions or add information not in the chat
3. DO NOT provide compliance advice or make decisions
4. Focus on facts, decisions made, and next steps discussed
5. Be concise and actionable

Respond with valid JSON in this exact format:
{
  "overview": "Brief 2-3 sentence summary of the conversation",
  "keyDecisions": [
    {"decision": "What was decided", "context": "Why/how it was decided"}
  ],
  "currentBlockers": [
    {"description": "What's blocking progress", "severity": "low|medium|high|critical", "suggestedResolution": "If mentioned"}
  ],
  "nextSteps": [
    {"step": "What needs to be done", "priority": "high|medium|low", "estimatedTime": "If mentioned"}
  ],
  "importantDates": [
    {"date": "ISO date if specific", "description": "What the date is for", "type": "deadline|reminder|milestone|renewal"}
  ],
  "conversationHighlights": ["Key point 1", "Key point 2"]
}`;

  /**
   * Main sync function - triggered by user clicking "Sync Dashboard"
   */
  async syncDashboard(request: DashboardSyncRequest): Promise<DashboardSyncResponse> {
    const startTime = Date.now();
    const { userId, sessionId, forceFullSync } = request;
    
    logger.info('Dashboard sync started', { userId, forceFullSync });

    try {
      // 1. Get all chat artifacts for the user
      const artifacts = await this.getChatArtifacts(userId, sessionId);
      
      // 2. Get chat history
      const chatHistory = await this.getChatHistory(userId, sessionId);
      
      // 3. Get business profile
      const businessProfile = await this.getBusinessProfile(userId);
      
      // 4. Get previous snapshot for change detection
      const previousSnapshot = await this.getLatestSnapshot(userId);
      
      // 5. Build dashboard sections
      const businessOverview = this.buildBusinessOverview(businessProfile, artifacts);
      const timeline = this.buildTimelineView(artifacts);
      const todos = this.buildTodoList(artifacts, timeline);
      const documents = await this.buildDocumentsChecklist(userId, artifacts);
      const complianceScore = this.calculateComplianceScore(todos, documents, timeline);
      const chatSummary = await this.generateChatSummary(chatHistory, artifacts);
      const riskHeatmap = this.buildRiskHeatmap(complianceScore, documents, timeline);
      
      // 6. Detect changes since last sync
      const changes = previousSnapshot 
        ? this.detectChanges(previousSnapshot, { businessOverview, timeline, todos, documents, complianceScore })
        : [];

      // 7. Create new snapshot
      const snapshotId = uuidv4();
      const snapshot: DashboardSnapshot = {
        id: uuidv4(),
        userId,
        snapshotId,
        version: previousSnapshot ? previousSnapshot.version + 1 : 1,
        businessOverview,
        timeline,
        todos,
        documents,
        complianceScore,
        chatSummary,
        riskHeatmap,
        generatedAt: new Date(),
        lastSyncedAt: new Date(),
        artifactsUsed: artifacts.map(a => a.id),
        changesSinceLastSync: changes
      };

      // 8. Save snapshot to database
      await this.saveSnapshot(snapshot);
      
      const syncDuration = Date.now() - startTime;
      
      logger.info('Dashboard sync completed', { 
        userId, 
        snapshotId, 
        duration: syncDuration,
        artifactsProcessed: artifacts.length 
      });

      return {
        success: true,
        snapshotId,
        snapshot,
        syncDuration,
        artifactsProcessed: artifacts.length,
        changes
      };

    } catch (error: any) {
      logger.error('Dashboard sync failed', { userId, error: error.message });
      
      return {
        success: false,
        snapshotId: '',
        snapshot: this.getEmptySnapshot(userId),
        syncDuration: Date.now() - startTime,
        artifactsProcessed: 0,
        changes: [],
        error: error.message
      };
    }
  }

  /**
   * Get chat artifacts from database
   */
  private async getChatArtifacts(userId: string, sessionId?: string): Promise<ChatArtifact[]> {
    if (!supabase) {
      logger.warn('Supabase not configured, returning mock artifacts');
      return [];
    }

    try {
      let query = supabase
        .from('chat_artifacts')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (sessionId) {
        query = query.eq('session_id', sessionId);
      }

      const { data, error } = await query;

      if (error) {
        logger.error('Error fetching chat artifacts', { error });
        return [];
      }

      return (data || []).map(row => ({
        id: row.id,
        userId: row.user_id,
        sessionId: row.session_id,
        type: row.type,
        data: row.data,
        agentSource: row.agent_source,
        messageId: row.message_id,
        createdAt: new Date(row.created_at),
        updatedAt: new Date(row.updated_at)
      }));
    } catch (error) {
      logger.error('Exception fetching chat artifacts', { error });
      return [];
    }
  }

  /**
   * Check if userId is a valid UUID
   */
  private isValidUUID(id: string): boolean {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return uuidRegex.test(id);
  }

  /**
   * Get chat history for user
   */
  private async getChatHistory(userId: string, sessionId?: string): Promise<Message[]> {
    if (!supabase) {
      return [];
    }

    // Skip for guest users - sessions table requires UUID
    if (!this.isValidUUID(userId)) {
      logger.debug('Skipping chat history fetch for non-UUID user', { userId });
      return [];
    }

    try {
      // Get user's sessions
      let sessionsQuery = supabase
        .from('sessions')
        .select('id')
        .eq('user_id', userId);

      if (sessionId) {
        sessionsQuery = sessionsQuery.eq('id', sessionId);
      }

      const { data: sessions, error: sessionsError } = await sessionsQuery;

      if (sessionsError || !sessions?.length) {
        return [];
      }

      const sessionIds = sessions.map(s => s.id);

      // Get messages from those sessions
      const { data: messages, error: messagesError } = await supabase
        .from('messages')
        .select('*')
        .in('session_id', sessionIds)
        .order('timestamp', { ascending: true });

      if (messagesError) {
        logger.error('Error fetching messages', { error: messagesError });
        return [];
      }

      return messages || [];
    } catch (error) {
      logger.error('Exception fetching chat history', { error });
      return [];
    }
  }

  /**
   * Get business profile
   */
  private async getBusinessProfile(userId: string): Promise<BusinessProfile | null> {
    if (!supabase) {
      return null;
    }

    // Skip for guest users - business_profiles table requires UUID
    if (!this.isValidUUID(userId)) {
      logger.debug('Skipping business profile fetch for non-UUID user', { userId });
      return null;
    }

    try {
      const { data, error } = await supabase
        .from('business_profiles')
        .select('*')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false })
        .limit(1)
        .single();

      if (error || !data) {
        return null;
      }

      return data as BusinessProfile;
    } catch (error) {
      return null;
    }
  }

  /**
   * Get latest dashboard snapshot (from local storage)
   */
  private async getLatestSnapshot(userId: string): Promise<DashboardSnapshot | null> {
    // First try local storage
    const localSnapshot = localDashboardStore.getDashboard(userId);
    if (localSnapshot) {
      // Convert string dates back to Date objects
      return {
        ...localSnapshot,
        generatedAt: new Date(localSnapshot.generatedAt),
        lastSyncedAt: localSnapshot.lastSyncedAt ? new Date(localSnapshot.lastSyncedAt) : undefined
      } as DashboardSnapshot;
    }
    
    // Fall back to Supabase if configured
    if (!supabase) {
      return null;
    }

    try {
      const { data, error } = await supabase
        .from('dashboard_snapshots')
        .select('*')
        .eq('user_id', userId)
        .order('generated_at', { ascending: false })
        .limit(1)
        .single();

      if (error || !data) {
        return null;
      }

      return data as DashboardSnapshot;
    } catch (error) {
      return null;
    }
  }

  /**
   * Build business overview from profile and artifacts
   */
  private buildBusinessOverview(
    profile: BusinessProfile | null,
    artifacts: ChatArtifact[]
  ): BusinessOverview {
    // Find latest business profile artifact
    const profileArtifact = artifacts.find(a => a.type === 'business_profile');
    const profileData = profileArtifact?.data || {};

    // Determine business structure
    let structure: BusinessOverview['structure'] = 'Not Set';
    const businessType = profile?.business_type?.toLowerCase() || profileData.business_type?.toLowerCase() || '';
    
    if (businessType.includes('proprietor')) structure = 'Proprietorship';
    else if (businessType.includes('partner')) structure = 'Partnership';
    else if (businessType.includes('llp')) structure = 'LLP';
    else if (businessType.includes('pvt') || businessType.includes('private')) structure = 'Pvt Ltd';
    else if (businessType.includes('public')) structure = 'Public Ltd';

    // Determine current phase
    let currentPhase: BusinessPhase = 'idea_stage';
    const complianceArtifacts = artifacts.filter(a => a.type === 'compliance');
    const timelineArtifacts = artifacts.filter(a => a.type === 'timeline');
    
    if (complianceArtifacts.length > 0 || timelineArtifacts.length > 0) {
      currentPhase = 'planning';
    }
    if (profile?.business_name) {
      currentPhase = 'registration';
    }

    return {
      businessName: profile?.business_name || profileData.business_name,
      businessType: profile?.business_type || profileData.business_type,
      businessIdea: profile?.business_idea || profileData.business_idea,
      structure,
      location: {
        state: profile?.state || profileData.state,
        city: profile?.city || profileData.city
      },
      currentPhase,
      targetPlatforms: profile?.target_platforms || profileData.target_platforms || [],
      industry: profileData.industry,
      annualTurnover: profile?.annual_turnover,
      employeeCount: profile?.employee_count,
      registrationStatus: profile ? 'in_progress' : 'not_started'
    };
  }

  /**
   * Build timeline view from artifacts
   */
  private buildTimelineView(artifacts: ChatArtifact[]): TimelineView {
    const timelineArtifacts = artifacts.filter(a => a.type === 'timeline');
    
    if (timelineArtifacts.length === 0) {
      return {
        totalWeeks: 0,
        currentWeek: 0,
        items: [],
        parallelTracks: []
      };
    }

    // Merge all timeline artifacts
    const allItems: TimelineTask[] = [];
    let maxWeek = 0;

    for (const artifact of timelineArtifacts) {
      const timelineData = artifact.data;
      
      if (timelineData.items && Array.isArray(timelineData.items)) {
        for (const item of timelineData.items) {
          allItems.push({
            id: item.id || uuidv4(),
            title: item.title || item.compliance,
            description: item.description,
            week: item.week || 1,
            estimatedDays: item.estimatedDays || 7,
            status: item.status || 'not_started',
            category: item.category || 'compliance',
            dependencies: item.dependencies || [],
            authority: item.authority,
            priority: item.priority || 'medium'
          });
          
          if (item.week > maxWeek) maxWeek = item.week;
        }
      }
    }

    // Remove duplicates by title
    const uniqueItems = allItems.filter((item, index, self) =>
      index === self.findIndex(t => t.title === item.title)
    );

    // Build parallel tracks (items in the same week)
    const weekGroups: { [week: number]: string[] } = {};
    uniqueItems.forEach(item => {
      if (!weekGroups[item.week]) weekGroups[item.week] = [];
      weekGroups[item.week].push(item.id);
    });

    const parallelTracks = Object.entries(weekGroups).map(([week, taskIds]) => ({
      name: `Week ${week}`,
      taskIds,
      canRunSimultaneously: taskIds.length > 1
    }));

    return {
      totalWeeks: maxWeek,
      currentWeek: 1, // Would be calculated based on actual progress
      items: uniqueItems,
      parallelTracks
    };
  }

  /**
   * Build todo list from artifacts and timeline
   */
  private buildTodoList(artifacts: ChatArtifact[], timeline: TimelineView): TodoList {
    const todos: TodoItem[] = [];

    // Convert timeline tasks to todos
    for (const task of timeline.items) {
      todos.push({
        id: `todo-${task.id}`,
        title: task.title,
        description: task.description,
        category: this.mapTaskCategoryToTodoCategory(task.category),
        priority: task.priority,
        status: task.status === 'completed' ? 'completed' : 'pending',
        source: 'timeline',
        relatedComplianceId: task.id
      });
    }

    // Add compliance-specific todos from artifacts
    const complianceArtifacts = artifacts.filter(a => a.type === 'compliance');
    for (const artifact of complianceArtifacts) {
      const complianceData = artifact.data;
      
      if (complianceData.compliances && Array.isArray(complianceData.compliances)) {
        for (const compliance of complianceData.compliances) {
          // Check if already in todos
          const exists = todos.some(t => t.title === compliance.name);
          if (!exists) {
            todos.push({
              id: `todo-compliance-${compliance.id || uuidv4()}`,
              title: `Complete ${compliance.name}`,
              description: compliance.description,
              category: 'compliance',
              priority: compliance.mandatory ? 'high' : 'medium',
              status: compliance.status || 'pending',
              source: 'compliance',
              relatedComplianceId: compliance.id
            });
          }
        }
      }
    }

    const completedCount = todos.filter(t => t.status === 'completed').length;
    const completionPercentage = todos.length > 0 
      ? Math.round((completedCount / todos.length) * 100) 
      : 0;

    return {
      items: todos,
      completedCount,
      totalCount: todos.length,
      completionPercentage,
      lastUpdated: new Date()
    };
  }

  private mapTaskCategoryToTodoCategory(category: string): TodoItem['category'] {
    const mapping: { [key: string]: TodoItem['category'] } = {
      'compliance': 'compliance',
      'platform': 'platform',
      'documentation': 'documentation',
      'registration': 'registration'
    };
    return mapping[category] || 'other';
  }

  /**
   * Build documents checklist
   */
  private async buildDocumentsChecklist(
    userId: string,
    artifacts: ChatArtifact[]
  ): Promise<DocumentsChecklist> {
    const required: DocumentChecklistItem[] = [];
    const uploaded: DocumentChecklistItem[] = [];
    const missing: DocumentChecklistItem[] = [];
    const reusable: DocumentChecklistItem[] = [];

    // Get required documents from artifacts
    const documentArtifacts = artifacts.filter(a => a.type === 'documents');
    const complianceArtifacts = artifacts.filter(a => a.type === 'compliance');

    // Collect all required documents
    const requiredDocsSet = new Set<string>();
    
    for (const artifact of [...documentArtifacts, ...complianceArtifacts]) {
      const data = artifact.data;
      
      if (data.documents_required && Array.isArray(data.documents_required)) {
        data.documents_required.forEach((doc: string) => requiredDocsSet.add(doc));
      }
      
      if (data.compliances && Array.isArray(data.compliances)) {
        for (const compliance of data.compliances) {
          if (compliance.documents_required) {
            compliance.documents_required.forEach((doc: string) => requiredDocsSet.add(doc));
          }
        }
      }
    }

    // Get uploaded documents from database
    let uploadedDocs: any[] = [];
    if (supabase && this.isValidUUID(userId)) {
      const { data } = await supabase
        .from('documents')
        .select('*')
        .eq('user_id', userId);
      uploadedDocs = data || [];
    }

    const uploadedDocTypes = new Set(uploadedDocs.map(d => d.document_type));

    // Build checklist items
    for (const docType of requiredDocsSet) {
      const isUploaded = uploadedDocTypes.has(docType);
      const item: DocumentChecklistItem = {
        id: `doc-${docType.replace(/\s+/g, '-').toLowerCase()}`,
        documentType: docType,
        displayName: docType,
        category: this.categorizeDocument(docType),
        status: isUploaded ? 'uploaded' : 'not_uploaded',
        isRequired: true,
        requiredFor: this.getRequiredForCompliances(docType, complianceArtifacts)
      };

      required.push(item);
      
      if (isUploaded) {
        uploaded.push(item);
      } else {
        missing.push(item);
      }
    }

    // Check for reusable documents
    for (const uploadedDoc of uploaded) {
      const reusableFor = this.findReusableCompliances(uploadedDoc.documentType, complianceArtifacts);
      if (reusableFor.length > 0) {
        reusable.push({
          ...uploadedDoc,
          reusableFor
        });
      }
    }

    return {
      required,
      uploaded,
      missing,
      reusable,
      totalRequired: required.length,
      totalUploaded: uploaded.length,
      completionPercentage: required.length > 0 
        ? Math.round((uploaded.length / required.length) * 100) 
        : 0
    };
  }

  private categorizeDocument(docType: string): DocumentChecklistItem['category'] {
    const lower = docType.toLowerCase();
    if (lower.includes('aadhaar') || lower.includes('pan') || lower.includes('passport')) return 'identity';
    if (lower.includes('address') || lower.includes('bill') || lower.includes('rent')) return 'address';
    if (lower.includes('gst') || lower.includes('fssai') || lower.includes('license')) return 'license';
    if (lower.includes('bank') || lower.includes('cheque')) return 'financial';
    if (lower.includes('partnership') || lower.includes('moa') || lower.includes('incorporation')) return 'business';
    return 'other';
  }

  private getRequiredForCompliances(docType: string, artifacts: ChatArtifact[]): string[] {
    const requiredFor: string[] = [];
    
    for (const artifact of artifacts) {
      if (artifact.data.compliances) {
        for (const compliance of artifact.data.compliances) {
          if (compliance.documents_required?.includes(docType)) {
            requiredFor.push(compliance.name);
          }
        }
      }
    }
    
    return [...new Set(requiredFor)];
  }

  private findReusableCompliances(docType: string, artifacts: ChatArtifact[]): string[] {
    // Find all compliances that accept this document type
    return this.getRequiredForCompliances(docType, artifacts);
  }

  /**
   * Calculate compliance score
   */
  private calculateComplianceScore(
    todos: TodoList,
    documents: DocumentsChecklist,
    timeline: TimelineView
  ): ComplianceScore {
    const factors: ComplianceScoreFactor[] = [];
    let totalPoints = 0;
    let earnedPoints = 0;

    // Factor 1: Task completion (40 points max)
    const taskWeight = 40;
    const taskScore = todos.totalCount > 0 
      ? (todos.completedCount / todos.totalCount) * taskWeight 
      : 0;
    factors.push({
      factor: 'Task Completion',
      impact: taskScore > 20 ? 'positive' : taskScore > 10 ? 'neutral' : 'negative',
      points: Math.round(taskScore),
      description: `${todos.completedCount} of ${todos.totalCount} tasks completed`,
      recommendation: taskScore < 20 ? 'Complete more pending tasks to improve score' : undefined
    });
    totalPoints += taskWeight;
    earnedPoints += taskScore;

    // Factor 2: Document upload (30 points max)
    const docWeight = 30;
    const docScore = documents.totalRequired > 0 
      ? (documents.totalUploaded / documents.totalRequired) * docWeight 
      : docWeight;
    factors.push({
      factor: 'Document Upload',
      impact: docScore > 15 ? 'positive' : docScore > 8 ? 'neutral' : 'negative',
      points: Math.round(docScore),
      description: `${documents.totalUploaded} of ${documents.totalRequired} documents uploaded`,
      recommendation: documents.missing.length > 0 
        ? `Upload missing documents: ${documents.missing.slice(0, 3).map(d => d.displayName).join(', ')}` 
        : undefined
    });
    totalPoints += docWeight;
    earnedPoints += docScore;

    // Factor 3: Timeline progress (20 points max)
    const timelineWeight = 20;
    const completedTasks = timeline.items.filter(t => t.status === 'completed').length;
    const timelineScore = timeline.items.length > 0 
      ? (completedTasks / timeline.items.length) * timelineWeight 
      : 0;
    factors.push({
      factor: 'Timeline Progress',
      impact: timelineScore > 10 ? 'positive' : timelineScore > 5 ? 'neutral' : 'negative',
      points: Math.round(timelineScore),
      description: `Week ${timeline.currentWeek} of ${timeline.totalWeeks}`,
      recommendation: timelineScore < 10 ? 'Follow the timeline to stay on track' : undefined
    });
    totalPoints += timelineWeight;
    earnedPoints += timelineScore;

    // Factor 4: High priority items (10 points max)
    const priorityWeight = 10;
    const highPriorityTodos = todos.items.filter(t => t.priority === 'high');
    const completedHighPriority = highPriorityTodos.filter(t => t.status === 'completed').length;
    const priorityScore = highPriorityTodos.length > 0 
      ? (completedHighPriority / highPriorityTodos.length) * priorityWeight 
      : priorityWeight;
    factors.push({
      factor: 'High Priority Tasks',
      impact: priorityScore > 5 ? 'positive' : priorityScore > 2 ? 'neutral' : 'negative',
      points: Math.round(priorityScore),
      description: `${completedHighPriority} of ${highPriorityTodos.length} high priority tasks done`,
      recommendation: priorityScore < 5 ? 'Focus on high priority tasks first' : undefined
    });
    totalPoints += priorityWeight;
    earnedPoints += priorityScore;

    // Calculate final score
    const score = Math.round((earnedPoints / totalPoints) * 100);
    
    // Determine grade
    let grade: ComplianceScore['grade'];
    if (score >= 90) grade = 'A';
    else if (score >= 75) grade = 'B';
    else if (score >= 60) grade = 'C';
    else if (score >= 40) grade = 'D';
    else grade = 'F';

    // Determine risk level
    let riskLevel: ComplianceScore['breakdown']['riskLevel'];
    if (score >= 75) riskLevel = 'low';
    else if (score >= 50) riskLevel = 'medium';
    else if (score >= 25) riskLevel = 'high';
    else riskLevel = 'critical';

    return {
      score,
      grade,
      breakdown: {
        tasksCompleted: todos.completedCount,
        tasksTotal: todos.totalCount,
        documentsUploaded: documents.totalUploaded,
        documentsRequired: documents.totalRequired,
        mandatoryCompleted: completedHighPriority,
        mandatoryTotal: highPriorityTodos.length,
        riskLevel
      },
      factors,
      trend: 'stable', // Would compare with previous snapshot
      lastCalculated: new Date()
    };
  }

  /**
   * Generate AI chat summary
   */
  private async generateChatSummary(
    chatHistory: Message[],
    artifacts: ChatArtifact[]
  ): Promise<ChatSummary> {
    if (chatHistory.length === 0) {
      return this.getEmptyChatSummary();
    }

    try {
      // Prepare chat history for summarization
      const chatText = chatHistory
        .slice(-50) // Last 50 messages
        .map(m => `${m.role}: ${m.content}`)
        .join('\n');

      const prompt = `Analyze this business compliance conversation and provide a structured summary:

${chatText}

Remember:
- Only include information explicitly stated
- Do not make assumptions
- Focus on decisions, blockers, and next steps`;

      const response = await llmProvider.generateJSON<{
        overview: string;
        keyDecisions: { decision: string; context?: string }[];
        currentBlockers: { description: string; severity: string; suggestedResolution?: string }[];
        nextSteps: { step: string; priority: string; estimatedTime?: string }[];
        importantDates: { date?: string; description: string; type: string }[];
        conversationHighlights: string[];
      }>(prompt, this.SUMMARY_SYSTEM_PROMPT, { temperature: 0.3 });

      // Count unique sessions
      const sessionIds = new Set(chatHistory.map(m => m.session_id));

      return {
        overview: response.overview || 'No conversation summary available.',
        keyDecisions: (response.keyDecisions || []).map((d, i) => ({
          id: `decision-${i}`,
          decision: d.decision,
          madeAt: new Date(),
          context: d.context,
          impactedAreas: []
        })),
        currentBlockers: (response.currentBlockers || []).map((b, i) => ({
          id: `blocker-${i}`,
          description: b.description,
          severity: b.severity as any || 'medium',
          suggestedResolution: b.suggestedResolution
        })),
        nextSteps: (response.nextSteps || []).map((s, i) => ({
          id: `step-${i}`,
          step: s.step,
          priority: s.priority as any || 'medium',
          estimatedTime: s.estimatedTime
        })),
        importantDates: (response.importantDates || [])
          .filter(d => d.date)
          .map(d => ({
            date: new Date(d.date!),
            description: d.description,
            type: d.type as any || 'reminder'
          })),
        conversationHighlights: response.conversationHighlights || [],
        totalMessages: chatHistory.length,
        totalSessions: sessionIds.size,
        generatedAt: new Date()
      };

    } catch (error) {
      logger.error('Error generating chat summary', { error });
      return this.getEmptyChatSummary();
    }
  }

  private getEmptyChatSummary(): ChatSummary {
    return {
      overview: 'Start a conversation to see your summary here.',
      keyDecisions: [],
      currentBlockers: [],
      nextSteps: [],
      importantDates: [],
      conversationHighlights: [],
      totalMessages: 0,
      totalSessions: 0,
      generatedAt: new Date()
    };
  }

  /**
   * Build risk heatmap
   */
  private buildRiskHeatmap(
    complianceScore: ComplianceScore,
    documents: DocumentsChecklist,
    timeline: TimelineView
  ): RiskHeatmap {
    const categories: RiskCategory[] = [];
    const topRisks: RiskItem[] = [];

    // Compliance Risk
    const complianceRiskScore = 100 - complianceScore.score;
    categories.push({
      name: 'Compliance',
      level: this.scoreToRiskLevel(complianceRiskScore),
      score: complianceRiskScore,
      description: `Overall compliance score is ${complianceScore.score}%`
    });

    // Document Risk
    const docRiskScore = documents.totalRequired > 0 
      ? ((documents.totalRequired - documents.totalUploaded) / documents.totalRequired) * 100 
      : 0;
    categories.push({
      name: 'Documentation',
      level: this.scoreToRiskLevel(docRiskScore),
      score: Math.round(docRiskScore),
      description: `${documents.missing.length} documents are missing`
    });

    // Timeline Risk
    const delayedTasks = timeline.items.filter(t => 
      t.status === 'not_started' && t.priority === 'high'
    ).length;
    const timelineRiskScore = timeline.items.length > 0 
      ? (delayedTasks / timeline.items.length) * 100 
      : 0;
    categories.push({
      name: 'Timeline',
      level: this.scoreToRiskLevel(timelineRiskScore),
      score: Math.round(timelineRiskScore),
      description: `${delayedTasks} high-priority tasks not started`
    });

    // Add specific risk items
    if (documents.missing.length > 0) {
      topRisks.push({
        id: 'risk-missing-docs',
        title: 'Missing Required Documents',
        category: 'Documentation',
        severity: documents.missing.length > 3 ? 'high' : 'medium',
        likelihood: 'certain',
        impact: 'Cannot complete registrations without required documents',
        mitigation: `Upload missing documents: ${documents.missing.slice(0, 2).map(d => d.displayName).join(', ')}`
      });
    }

    if (complianceScore.score < 50) {
      topRisks.push({
        id: 'risk-low-compliance',
        title: 'Low Compliance Score',
        category: 'Compliance',
        severity: 'high',
        likelihood: 'likely',
        impact: 'Business may face penalties or operational delays',
        mitigation: 'Complete pending compliance tasks as per timeline'
      });
    }

    // Calculate overall risk
    const avgRiskScore = categories.reduce((sum, c) => sum + c.score, 0) / categories.length;

    return {
      overallRisk: this.scoreToRiskLevel(avgRiskScore),
      categories,
      topRisks,
      mitigationSuggestions: complianceScore.factors
        .filter(f => f.recommendation)
        .map(f => f.recommendation!)
    };
  }

  private scoreToRiskLevel(score: number): 'low' | 'medium' | 'high' | 'critical' {
    if (score <= 25) return 'low';
    if (score <= 50) return 'medium';
    if (score <= 75) return 'high';
    return 'critical';
  }

  /**
   * Detect changes since last sync
   */
  private detectChanges(
    previousSnapshot: DashboardSnapshot,
    current: Partial<DashboardSnapshot>
  ): ChangeLog[] {
    const changes: ChangeLog[] = [];

    // Compare todos
    if (current.todos) {
      const prevTodos = new Set(previousSnapshot.todos.items.map(t => t.id));
      const currTodos = new Set(current.todos.items.map(t => t.id));

      for (const todo of current.todos.items) {
        if (!prevTodos.has(todo.id)) {
          changes.push({
            changeType: 'added',
            category: 'todo',
            description: `New task: ${todo.title}`,
            timestamp: new Date()
          });
        }
      }

      // Check for completed tasks
      const prevCompleted = previousSnapshot.todos.items.filter(t => t.status === 'completed');
      const currCompleted = current.todos.items.filter(t => t.status === 'completed');
      
      if (currCompleted.length > prevCompleted.length) {
        const newlyCompleted = currCompleted.length - prevCompleted.length;
        changes.push({
          changeType: 'completed',
          category: 'todo',
          description: `${newlyCompleted} task(s) completed`,
          timestamp: new Date()
        });
      }
    }

    // Compare compliance score
    if (current.complianceScore && previousSnapshot.complianceScore) {
      const scoreDiff = current.complianceScore.score - previousSnapshot.complianceScore.score;
      if (Math.abs(scoreDiff) >= 5) {
        changes.push({
          changeType: 'updated',
          category: 'compliance',
          description: `Compliance score ${scoreDiff > 0 ? 'increased' : 'decreased'} by ${Math.abs(scoreDiff)} points`,
          timestamp: new Date(),
          previousValue: previousSnapshot.complianceScore.score,
          newValue: current.complianceScore.score
        });
      }
    }

    // Compare documents
    if (current.documents && previousSnapshot.documents) {
      const newUploads = current.documents.totalUploaded - previousSnapshot.documents.totalUploaded;
      if (newUploads > 0) {
        changes.push({
          changeType: 'added',
          category: 'document',
          description: `${newUploads} new document(s) uploaded`,
          timestamp: new Date()
        });
      }
    }

    return changes;
  }

  /**
   * Save snapshot (to local storage - Supabase optional)
   */
  private async saveSnapshot(snapshot: DashboardSnapshot): Promise<void> {
    // Always save to local storage (convert dates to strings for JSON)
    try {
      const localSnapshot = {
        ...snapshot,
        generatedAt: snapshot.generatedAt instanceof Date 
          ? snapshot.generatedAt.toISOString() 
          : snapshot.generatedAt,
        lastSyncedAt: snapshot.lastSyncedAt instanceof Date 
          ? snapshot.lastSyncedAt.toISOString() 
          : snapshot.lastSyncedAt
      };
      localDashboardStore.saveDashboard(snapshot.userId, localSnapshot);
      logger.info('Dashboard snapshot saved to local storage', { userId: snapshot.userId, snapshotId: snapshot.snapshotId });
    } catch (error: any) {
      logger.error('Error saving to local storage', { error: error.message });
    }

    // Optionally save to Supabase if configured
    if (!supabase) {
      return;
    }

    try {
      const { error } = await supabase
        .from('dashboard_snapshots')
        .insert({
          id: snapshot.id,
          user_id: snapshot.userId,
          snapshot_id: snapshot.snapshotId,
          version: snapshot.version,
          business_overview: snapshot.businessOverview,
          timeline: snapshot.timeline,
          todos: snapshot.todos,
          documents: snapshot.documents,
          compliance_score: snapshot.complianceScore,
          chat_summary: snapshot.chatSummary,
          risk_heatmap: snapshot.riskHeatmap,
          generated_at: snapshot.generatedAt,
          last_synced_at: snapshot.lastSyncedAt,
          artifacts_used: snapshot.artifactsUsed,
          changes_since_last_sync: snapshot.changesSinceLastSync
        });

      if (error) {
        // Log but don't throw - local storage is the primary store now
        logger.warn('Error saving dashboard snapshot to Supabase (non-critical)', { error });
      }
    } catch (error) {
      logger.warn('Exception saving dashboard snapshot to Supabase (non-critical)', { error });
    }
  }

  /**
   * Get empty snapshot for error cases
   */
  private getEmptySnapshot(userId: string): DashboardSnapshot {
    return {
      id: uuidv4(),
      userId,
      snapshotId: uuidv4(),
      version: 0,
      businessOverview: {
        structure: 'Not Set',
        location: {},
        currentPhase: 'idea_stage',
        targetPlatforms: [],
        registrationStatus: 'not_started'
      },
      timeline: {
        totalWeeks: 0,
        currentWeek: 0,
        items: [],
        parallelTracks: []
      },
      todos: {
        items: [],
        completedCount: 0,
        totalCount: 0,
        completionPercentage: 0,
        lastUpdated: new Date()
      },
      documents: {
        required: [],
        uploaded: [],
        missing: [],
        reusable: [],
        totalRequired: 0,
        totalUploaded: 0,
        completionPercentage: 0
      },
      complianceScore: {
        score: 0,
        grade: 'F',
        breakdown: {
          tasksCompleted: 0,
          tasksTotal: 0,
          documentsUploaded: 0,
          documentsRequired: 0,
          mandatoryCompleted: 0,
          mandatoryTotal: 0,
          riskLevel: 'low'
        },
        factors: [],
        trend: 'stable',
        lastCalculated: new Date()
      },
      chatSummary: this.getEmptyChatSummary(),
      riskHeatmap: {
        overallRisk: 'low',
        categories: [],
        topRisks: [],
        mitigationSuggestions: []
      },
      generatedAt: new Date(),
      lastSyncedAt: new Date(),
      artifactsUsed: []
    };
  }

  /**
   * Store a chat artifact (called by other agents)
   */
  async storeArtifact(artifact: Omit<ChatArtifact, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
    const id = uuidv4();
    
    if (!supabase) {
      logger.warn('Supabase not configured, artifact not stored');
      return id;
    }

    try {
      const { error } = await supabase
        .from('chat_artifacts')
        .insert({
          id,
          user_id: artifact.userId,
          session_id: artifact.sessionId,
          type: artifact.type,
          data: artifact.data,
          agent_source: artifact.agentSource,
          message_id: artifact.messageId,
          created_at: new Date(),
          updated_at: new Date()
        });

      if (error) {
        logger.error('Error storing artifact', { error });
        throw error;
      }

      logger.info('Artifact stored', { id, type: artifact.type });
      return id;

    } catch (error) {
      logger.error('Exception storing artifact', { error });
      throw error;
    }
  }

  /**
   * Get sync status for a user
   */
  async getSyncStatus(userId: string): Promise<{
    lastSyncedAt: Date | null;
    pendingArtifacts: number;
    syncInProgress: boolean;
  }> {
    const latestSnapshot = await this.getLatestSnapshot(userId);
    const artifacts = await this.getChatArtifacts(userId);
    
    const lastSyncedAt = latestSnapshot?.lastSyncedAt || null;
    
    // Count artifacts created after last sync
    const pendingArtifacts = lastSyncedAt 
      ? artifacts.filter(a => a.createdAt > lastSyncedAt).length 
      : artifacts.length;

    return {
      lastSyncedAt,
      pendingArtifacts,
      syncInProgress: false // Would be tracked separately
    };
  }
}

export default new DashboardSyncAgent();
