import { v4 as uuidv4 } from 'uuid';
import googleOAuthService from '../services/googleOAuthService';
import {
  TaskSchedulerOutput,
  GoogleCalendarEvent,
  GoogleTask,
  SyncResult,
  SyncRecord,
  SyncStatus,
  SyncTargetType,
  GoogleSyncError,
  GoogleSyncErrorCode,
  UserSyncPreferences
} from '../types/google';
import { AgentResponse, AgentType, Intent, ChatContext } from '../types';
import logger from '../utils/logger';

/**
 * Google Integration Agent
 * Responsibilities:
 * - Handle Google Calendar API operations
 * - Handle Google Tasks API operations
 * - Add reminders & notifications
 * - Handle failures gracefully with retry logic
 * - Track sync status
 */
class GoogleIntegrationAgent {
  // Default task list name for compliance tasks
  private readonly DEFAULT_TASK_LIST = 'MSME Compliance Tasks';

  // Retry configuration
  private readonly MAX_RETRIES = 3;
  private readonly RETRY_DELAY_MS = 1000;

  // In-memory sync records (in production, use database)
  private syncRecords: Map<string, SyncRecord[]> = new Map();

  /**
   * Process sync request - main entry point
   */
  async process(
    userMessage: string,
    context: ChatContext,
    schedulerOutput: TaskSchedulerOutput,
    syncTarget: 'calendar' | 'tasks' | 'both'
  ): Promise<AgentResponse> {
    try {
      logger.info('Google Integration Agent processing sync request', {
        userId: context.user_id,
        syncTarget,
        eventsCount: schedulerOutput.calendarEvents.length,
        tasksCount: schedulerOutput.googleTasks.length
      });

      // Check if user is connected to Google
      const oauthStatus = await googleOAuthService.getOAuthStatus(context.user_id);
      
      if (!oauthStatus.isConnected) {
        return {
          message: this.buildOAuthRequiredMessage(context.user_id, context.session_id),
          agent_used: AgentType.NOTIFICATION,
          intent: Intent.STATUS_QUERY,
          requires_followup: true,
          metadata: {
            requiresOAuth: true,
            authUrl: googleOAuthService.getAuthorizationUrl(context.user_id, context.session_id)
          }
        };
      }

      // Perform sync based on target
      let result: SyncResult;
      
      switch (syncTarget) {
        case 'calendar':
          result = await this.syncToCalendar(context.user_id, context.session_id, schedulerOutput);
          break;
        case 'tasks':
          result = await this.syncToTasks(context.user_id, context.session_id, schedulerOutput);
          break;
        case 'both':
          result = await this.syncToBoth(context.user_id, context.session_id, schedulerOutput);
          break;
      }

      // Build response message
      const message = this.buildSyncResultMessage(result, syncTarget);

      return {
        message,
        agent_used: AgentType.NOTIFICATION,
        intent: Intent.STATUS_QUERY,
        requires_followup: false,
        metadata: {
          syncResult: result,
          syncTarget
        }
      };

    } catch (error: any) {
      logger.error('Google Integration Agent error', { 
        error: error.message, 
        userId: context.user_id 
      });

      return {
        message: this.buildErrorMessage(error),
        agent_used: AgentType.NOTIFICATION,
        intent: Intent.STATUS_QUERY,
        requires_followup: true,
        metadata: {
          error: error.message
        }
      };
    }
  }

  /**
   * Sync events to Google Calendar
   */
  async syncToCalendar(
    userId: string,
    sessionId: string,
    schedulerOutput: TaskSchedulerOutput
  ): Promise<SyncResult> {
    const result: SyncResult = {
      success: true,
      syncedItems: [],
      failedItems: [],
      summary: {
        total: schedulerOutput.calendarEvents.length,
        successful: 0,
        failed: 0
      }
    };

    for (const event of schedulerOutput.calendarEvents) {
      try {
        const createdEvent = await this.retryOperation(
          () => googleOAuthService.createCalendarEvent(userId, event),
          this.MAX_RETRIES
        );

        // Store sync record
        const syncRecord: SyncRecord = {
          id: uuidv4(),
          userId,
          sessionId,
          targetType: SyncTargetType.GOOGLE_CALENDAR,
          status: SyncStatus.COMPLETED,
          googleEventId: createdEvent.id,
          itemTitle: event.summary,
          itemType: 'timeline',
          scheduledDate: event.start.date ? new Date(event.start.date) : undefined,
          syncedAt: new Date(),
          lastUpdatedAt: new Date(),
          consentTimestamp: new Date(),
          metadata: { htmlLink: createdEvent.htmlLink }
        };

        this.storeSyncRecord(userId, syncRecord);

        result.syncedItems.push({
          title: event.summary,
          type: SyncTargetType.GOOGLE_CALENDAR,
          googleId: createdEvent.id,
          htmlLink: createdEvent.htmlLink
        });
        result.summary.successful++;

      } catch (error: any) {
        result.failedItems.push({
          title: event.summary,
          type: SyncTargetType.GOOGLE_CALENDAR,
          error: error.message
        });
        result.summary.failed++;

        // Store failed sync record
        this.storeSyncRecord(userId, {
          id: uuidv4(),
          userId,
          sessionId,
          targetType: SyncTargetType.GOOGLE_CALENDAR,
          status: SyncStatus.FAILED,
          itemTitle: event.summary,
          itemType: 'timeline',
          lastUpdatedAt: new Date(),
          consentTimestamp: new Date(),
          errorMessage: error.message
        });
      }
    }

    result.success = result.summary.failed === 0;
    return result;
  }

  /**
   * Sync tasks to Google Tasks
   */
  async syncToTasks(
    userId: string,
    sessionId: string,
    schedulerOutput: TaskSchedulerOutput
  ): Promise<SyncResult> {
    const result: SyncResult = {
      success: true,
      syncedItems: [],
      failedItems: [],
      summary: {
        total: schedulerOutput.googleTasks.length,
        successful: 0,
        failed: 0
      }
    };

    try {
      // Get or create task list
      const taskList = await this.retryOperation(
        () => googleOAuthService.getOrCreateTaskList(userId, this.DEFAULT_TASK_LIST),
        this.MAX_RETRIES
      );

      for (const task of schedulerOutput.googleTasks) {
        try {
          const createdTask = await this.retryOperation(
            () => googleOAuthService.createTask(userId, task, taskList.id),
            this.MAX_RETRIES
          );

          // Store sync record
          const syncRecord: SyncRecord = {
            id: uuidv4(),
            userId,
            sessionId,
            targetType: SyncTargetType.GOOGLE_TASKS,
            status: SyncStatus.COMPLETED,
            googleTaskId: createdTask.id,
            googleTaskListId: taskList.id,
            itemTitle: task.title,
            itemType: 'timeline',
            scheduledDate: task.due ? new Date(task.due) : undefined,
            syncedAt: new Date(),
            lastUpdatedAt: new Date(),
            consentTimestamp: new Date()
          };

          this.storeSyncRecord(userId, syncRecord);

          result.syncedItems.push({
            title: task.title,
            type: SyncTargetType.GOOGLE_TASKS,
            googleId: createdTask.id
          });
          result.summary.successful++;

        } catch (error: any) {
          result.failedItems.push({
            title: task.title,
            type: SyncTargetType.GOOGLE_TASKS,
            error: error.message
          });
          result.summary.failed++;

          // Store failed sync record
          this.storeSyncRecord(userId, {
            id: uuidv4(),
            userId,
            sessionId,
            targetType: SyncTargetType.GOOGLE_TASKS,
            status: SyncStatus.FAILED,
            itemTitle: task.title,
            itemType: 'timeline',
            lastUpdatedAt: new Date(),
            consentTimestamp: new Date(),
            errorMessage: error.message
          });
        }
      }

    } catch (error: any) {
      // Failed to create/get task list
      logger.error('Failed to get/create task list', { error: error.message, userId });
      
      // Mark all tasks as failed
      for (const task of schedulerOutput.googleTasks) {
        result.failedItems.push({
          title: task.title,
          type: SyncTargetType.GOOGLE_TASKS,
          error: `Task list error: ${error.message}`
        });
        result.summary.failed++;
      }
    }

    result.success = result.summary.failed === 0;
    return result;
  }

  /**
   * Sync to both Calendar and Tasks
   */
  async syncToBoth(
    userId: string,
    sessionId: string,
    schedulerOutput: TaskSchedulerOutput
  ): Promise<SyncResult> {
    const [calendarResult, tasksResult] = await Promise.all([
      this.syncToCalendar(userId, sessionId, schedulerOutput),
      this.syncToTasks(userId, sessionId, schedulerOutput)
    ]);

    return {
      success: calendarResult.success && tasksResult.success,
      syncedItems: [...calendarResult.syncedItems, ...tasksResult.syncedItems],
      failedItems: [...calendarResult.failedItems, ...tasksResult.failedItems],
      summary: {
        total: calendarResult.summary.total + tasksResult.summary.total,
        successful: calendarResult.summary.successful + tasksResult.summary.successful,
        failed: calendarResult.summary.failed + tasksResult.summary.failed
      }
    };
  }

  /**
   * Retry an operation with exponential backoff
   */
  private async retryOperation<T>(
    operation: () => Promise<T>,
    maxRetries: number
  ): Promise<T> {
    let lastError: any;
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error: any) {
        lastError = error;
        
        // Check if error is retryable
        if (error.retryable === false) {
          throw error;
        }

        // Check for rate limit with retry-after
        const retryAfter = error.retryAfterMs || (this.RETRY_DELAY_MS * Math.pow(2, attempt - 1));
        
        if (attempt < maxRetries) {
          logger.warn(`Retry attempt ${attempt} after ${retryAfter}ms`, { error: error.message });
          await this.delay(retryAfter);
        }
      }
    }

    throw lastError;
  }

  /**
   * Delay helper
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Store sync record
   */
  private storeSyncRecord(userId: string, record: SyncRecord): void {
    const records = this.syncRecords.get(userId) || [];
    records.push(record);
    this.syncRecords.set(userId, records);
  }

  /**
   * Get sync records for a user
   */
  getSyncRecords(userId: string): SyncRecord[] {
    return this.syncRecords.get(userId) || [];
  }

  /**
   * Build OAuth required message
   */
  private buildOAuthRequiredMessage(userId: string, sessionId: string): string {
    const authUrl = googleOAuthService.getAuthorizationUrl(userId, sessionId);
    
    return `🔐 **Connect Your Google Account**

To sync your tasks and events with Google Calendar and Tasks, I need permission to access your Google account.

**What I'll be able to do:**
- ✅ Create calendar events with reminders
- ✅ Add tasks to your task list
- ✅ Set notification reminders

**What I won't do:**
- ❌ Read your existing events or tasks
- ❌ Share your data with third parties
- ❌ Access any other Google services

Click the link below to connect your Google account:
[Connect Google Account](${authUrl})

After connecting, please let me know and I'll proceed with the sync.`;
  }

  /**
   * Build sync result message
   */
  private buildSyncResultMessage(result: SyncResult, syncTarget: string): string {
    let message = '';

    if (result.success) {
      message = `✅ **Sync Completed Successfully!**\n\n`;
    } else if (result.summary.successful > 0) {
      message = `⚠️ **Partial Sync Completed**\n\n`;
    } else {
      message = `❌ **Sync Failed**\n\n`;
    }

    // Summary
    message += `**Summary:**\n`;
    message += `- Total items: ${result.summary.total}\n`;
    message += `- Successfully synced: ${result.summary.successful}\n`;
    if (result.summary.failed > 0) {
      message += `- Failed: ${result.summary.failed}\n`;
    }
    message += `\n`;

    // Synced items
    if (result.syncedItems.length > 0) {
      message += `**📅 Synced Items:**\n`;
      
      const calendarItems = result.syncedItems.filter(i => i.type === SyncTargetType.GOOGLE_CALENDAR);
      const taskItems = result.syncedItems.filter(i => i.type === SyncTargetType.GOOGLE_TASKS);

      if (calendarItems.length > 0) {
        message += `\n*Google Calendar Events:*\n`;
        calendarItems.slice(0, 5).forEach(item => {
          message += `- ${item.title}`;
          if (item.htmlLink) {
            message += ` [View](${item.htmlLink})`;
          }
          message += `\n`;
        });
        if (calendarItems.length > 5) {
          message += `- ...and ${calendarItems.length - 5} more\n`;
        }
      }

      if (taskItems.length > 0) {
        message += `\n*Google Tasks:*\n`;
        taskItems.slice(0, 5).forEach(item => {
          message += `- ${item.title}\n`;
        });
        if (taskItems.length > 5) {
          message += `- ...and ${taskItems.length - 5} more\n`;
        }
      }
      message += `\n`;
    }

    // Failed items
    if (result.failedItems.length > 0) {
      message += `**❌ Failed Items:**\n`;
      result.failedItems.slice(0, 3).forEach(item => {
        message += `- ${item.title}: ${item.error}\n`;
      });
      if (result.failedItems.length > 3) {
        message += `- ...and ${result.failedItems.length - 3} more\n`;
      }
      message += `\n`;
    }

    // Reminders info
    message += `**🔔 Reminders:**\n`;
    message += `- 1 day before each deadline\n`;
    message += `- 1 hour before each deadline\n\n`;

    // Next steps
    if (result.success) {
      message += `You can view and manage these items in your Google Calendar and Tasks apps. Is there anything else you'd like help with?`;
    } else {
      message += `Some items couldn't be synced. Would you like me to retry the failed items?`;
    }

    return message;
  }

  /**
   * Build error message
   */
  private buildErrorMessage(error: any): string {
    let message = `❌ **Unable to Complete Sync**\n\n`;

    if (error.code === GoogleSyncErrorCode.UNAUTHORIZED || error.code === GoogleSyncErrorCode.TOKEN_EXPIRED) {
      message += `Your Google authorization has expired. Please reconnect your Google account to continue.\n`;
    } else if (error.code === GoogleSyncErrorCode.QUOTA_EXCEEDED) {
      message += `Google API rate limit reached. Please try again in a few minutes.\n`;
    } else if (error.code === GoogleSyncErrorCode.NETWORK_ERROR) {
      message += `Network error occurred. Please check your internet connection and try again.\n`;
    } else {
      message += `An error occurred: ${error.message}\n`;
    }

    message += `\nWould you like me to try again?`;

    return message;
  }

  /**
   * Delete synced items (for undo functionality)
   */
  async undoSync(userId: string, syncRecordIds: string[]): Promise<{ success: boolean; message: string }> {
    const records = this.syncRecords.get(userId) || [];
    const toDelete = records.filter(r => syncRecordIds.includes(r.id) && r.status === SyncStatus.COMPLETED);

    let deletedCount = 0;
    let errorCount = 0;

    for (const record of toDelete) {
      try {
        if (record.targetType === SyncTargetType.GOOGLE_CALENDAR && record.googleEventId) {
          await googleOAuthService.deleteCalendarEvent(userId, record.googleEventId);
          deletedCount++;
        } else if (record.targetType === SyncTargetType.GOOGLE_TASKS && record.googleTaskId && record.googleTaskListId) {
          await googleOAuthService.deleteTask(userId, record.googleTaskId, record.googleTaskListId);
          deletedCount++;
        }

        // Update record status
        record.status = SyncStatus.PENDING;
        record.lastUpdatedAt = new Date();

      } catch (error: any) {
        logger.error('Failed to undo sync', { error: error.message, recordId: record.id });
        errorCount++;
      }
    }

    return {
      success: errorCount === 0,
      message: `Deleted ${deletedCount} items. ${errorCount > 0 ? `${errorCount} items could not be deleted.` : ''}`
    };
  }
}

export default new GoogleIntegrationAgent();
