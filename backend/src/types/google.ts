/**
 * Google Calendar & Tasks Integration Types
 * Used for sync functionality with Google services
 */

// ============================================
// GOOGLE OAUTH TYPES
// ============================================

export interface GoogleOAuthTokens {
  access_token: string;
  refresh_token?: string;
  token_type: string;
  expiry_date: number;
  scope: string;
}

export interface GoogleUserInfo {
  id: string;
  email: string;
  name: string;
  picture?: string;
}

export interface GoogleOAuthStatus {
  isConnected: boolean;
  email?: string;
  scopes?: string[];
  expiresAt?: Date;
}

// ============================================
// STRUCTURED WORKER AGENT OUTPUT TYPES
// ============================================

export type WorkerAgentOutputType = 'timeline' | 'compliance_list' | 'document_list' | 'status';

export interface TimelineItem {
  title: string;
  category: 'compliance' | 'state_compliance' | 'platform' | 'document' | 'other';
  estimatedDays: number;
  authority?: string;
  documentsRequired?: string[];
  dependencies?: string[];
  description?: string;
  priority?: 'high' | 'medium' | 'low';
}

export interface ComplianceListItem {
  title: string;
  category: 'central' | 'state' | 'local' | 'platform';
  status: 'pending' | 'in_progress' | 'completed' | 'not_applicable';
  deadline?: string;
  authority: string;
  estimatedCost?: { min: number; max: number; currency: string };
  documentsRequired?: string[];
  description?: string;
}

export interface DocumentListItem {
  title: string;
  category: 'identity' | 'address' | 'business' | 'financial' | 'license' | 'other';
  status: 'available' | 'missing' | 'expired' | 'pending_verification';
  requiredFor: string[];
  deadline?: string;
  description?: string;
}

export interface StatusItem {
  title: string;
  category: string;
  status: 'pending' | 'in_progress' | 'completed' | 'overdue';
  dueDate?: string;
  description?: string;
}

export interface StructuredWorkerOutput {
  type: WorkerAgentOutputType;
  items: TimelineItem[] | ComplianceListItem[] | DocumentListItem[] | StatusItem[];
  summary?: {
    totalItems: number;
    totalEstimatedDays?: number;
    totalEstimatedCost?: { min: number; max: number; currency: string };
  };
}

// ============================================
// GOOGLE CALENDAR EVENT TYPES
// ============================================

export interface GoogleCalendarEvent {
  summary: string;
  description?: string;
  start: {
    dateTime?: string;  // For timed events
    date?: string;      // For all-day events
    timeZone?: string;
  };
  end: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  };
  reminders?: {
    useDefault: boolean;
    overrides?: Array<{
      method: 'email' | 'popup';
      minutes: number;
    }>;
  };
  colorId?: string;
  location?: string;
}

export interface GoogleCalendarEventResponse extends GoogleCalendarEvent {
  id: string;
  htmlLink: string;
  status: string;
  created: string;
  updated: string;
}

// ============================================
// GOOGLE TASKS TYPES
// ============================================

export interface GoogleTask {
  title: string;
  notes?: string;
  due?: string;  // RFC 3339 timestamp
  status?: 'needsAction' | 'completed';
}

export interface GoogleTaskResponse extends GoogleTask {
  id: string;
  etag: string;
  kind: string;
  selfLink: string;
  position: string;
  updated: string;
}

export interface GoogleTaskList {
  id: string;
  title: string;
  etag: string;
  kind: string;
  selfLink: string;
  updated: string;
}

// ============================================
// TASK SCHEDULER TYPES
// ============================================

export interface ScheduledTask {
  id: string;
  title: string;
  description: string;
  startDate: Date;
  endDate: Date;
  category: string;
  priority: 'high' | 'medium' | 'low';
  dependencies: string[];
  reminders: TaskReminder[];
  metadata: Record<string, any>;
}

export interface TaskReminder {
  method: 'email' | 'popup' | 'sms';
  minutesBefore: number;
}

export interface TaskSchedulerOutput {
  calendarEvents: GoogleCalendarEvent[];
  googleTasks: GoogleTask[];
  scheduledTasks: ScheduledTask[];
  summary: {
    totalEvents: number;
    totalTasks: number;
    startDate: Date;
    endDate: Date;
    totalDays: number;
  };
}

// ============================================
// SYNC TRACKING TYPES
// ============================================

export enum SyncStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  PARTIAL = 'partial',
  FAILED = 'failed'
}

export enum SyncTargetType {
  GOOGLE_CALENDAR = 'google_calendar',
  GOOGLE_TASKS = 'google_tasks'
}

export interface SyncRecord {
  id: string;
  userId: string;
  sessionId: string;
  targetType: SyncTargetType;
  status: SyncStatus;
  googleEventId?: string;
  googleTaskId?: string;
  googleTaskListId?: string;
  itemTitle: string;
  itemType: WorkerAgentOutputType;
  scheduledDate?: Date;
  syncedAt?: Date;
  lastUpdatedAt: Date;
  errorMessage?: string;
  metadata?: Record<string, any>;
  consentTimestamp: Date;
}

export interface SyncResult {
  success: boolean;
  syncedItems: Array<{
    title: string;
    type: SyncTargetType;
    googleId: string;
    htmlLink?: string;
  }>;
  failedItems: Array<{
    title: string;
    type: SyncTargetType;
    error: string;
  }>;
  summary: {
    total: number;
    successful: number;
    failed: number;
  };
}

// ============================================
// CONSENT FLOW TYPES
// ============================================

export enum ConsentStatus {
  PENDING = 'pending',
  GRANTED = 'granted',
  DENIED = 'denied',
  EXPIRED = 'expired'
}

export interface ConsentRequest {
  userId: string;
  sessionId: string;
  itemsToSync: StructuredWorkerOutput;
  requestedAt: Date;
  expiresAt: Date;
}

export interface ConsentResponse {
  userId: string;
  sessionId: string;
  consentStatus: ConsentStatus;
  syncTarget?: 'calendar' | 'tasks' | 'both' | 'none';
  grantedAt?: Date;
  deniedAt?: Date;
}

// ============================================
// USER SYNC PREFERENCES
// ============================================

export interface UserSyncPreferences {
  userId: string;
  defaultReminderMinutes: number[];  // e.g., [1440, 60] for 1 day and 1 hour
  defaultSyncTarget: 'calendar' | 'tasks' | 'both';
  autoSyncEnabled: boolean;
  taskListName: string;  // Name of Google Tasks list to use
  calendarId: string;    // 'primary' or specific calendar ID
  timeZone: string;
  createdAt: Date;
  updatedAt: Date;
}

// ============================================
// ERROR TYPES
// ============================================

export enum GoogleSyncErrorCode {
  UNAUTHORIZED = 'UNAUTHORIZED',
  TOKEN_EXPIRED = 'TOKEN_EXPIRED',
  QUOTA_EXCEEDED = 'QUOTA_EXCEEDED',
  NETWORK_ERROR = 'NETWORK_ERROR',
  INVALID_REQUEST = 'INVALID_REQUEST',
  NOT_FOUND = 'NOT_FOUND',
  PERMISSION_DENIED = 'PERMISSION_DENIED',
  INTERNAL_ERROR = 'INTERNAL_ERROR'
}

export interface GoogleSyncError {
  code: GoogleSyncErrorCode;
  message: string;
  details?: any;
  retryable: boolean;
  retryAfterMs?: number;
}
