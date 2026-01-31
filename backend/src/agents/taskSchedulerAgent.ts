import { v4 as uuidv4 } from 'uuid';
import {
  StructuredWorkerOutput,
  TimelineItem,
  ComplianceListItem,
  DocumentListItem,
  StatusItem,
  TaskSchedulerOutput,
  ScheduledTask,
  GoogleCalendarEvent,
  GoogleTask,
  TaskReminder
} from '../types/google';
import { ChatContext } from '../types';
import logger from '../utils/logger';

/**
 * Task Scheduler Agent
 * Responsibilities:
 * - Convert structured worker output → dated tasks
 * - Calculate dates based on current date and estimated days
 * - Respect dependency ordering
 * - Generate calendar events and Google tasks
 * - Apply default reminders
 */
class TaskSchedulerAgent {
  // Default reminder settings: 1 day before and 1 hour before
  private readonly DEFAULT_REMINDERS: TaskReminder[] = [
    { method: 'email', minutesBefore: 1440 },  // 1 day
    { method: 'popup', minutesBefore: 60 }      // 1 hour
  ];

  private readonly DEFAULT_TIMEZONE = 'Asia/Kolkata';

  /**
   * Process structured output and convert to calendar events and tasks
   */
  async process(
    structuredOutput: StructuredWorkerOutput,
    context: ChatContext,
    options?: {
      startDate?: Date;
      timeZone?: string;
      customReminders?: TaskReminder[];
    }
  ): Promise<TaskSchedulerOutput> {
    const startDate = options?.startDate || new Date();
    const timeZone = options?.timeZone || this.DEFAULT_TIMEZONE;
    const reminders = options?.customReminders || this.DEFAULT_REMINDERS;

    logger.info('Task Scheduler processing structured output', {
      userId: context.user_id,
      type: structuredOutput.type,
      itemCount: structuredOutput.items.length
    });

    try {
      let scheduledTasks: ScheduledTask[] = [];

      switch (structuredOutput.type) {
        case 'timeline':
          scheduledTasks = this.processTimelineItems(
            structuredOutput.items as TimelineItem[],
            startDate,
            reminders
          );
          break;

        case 'compliance_list':
          scheduledTasks = this.processComplianceItems(
            structuredOutput.items as ComplianceListItem[],
            startDate,
            reminders
          );
          break;

        case 'document_list':
          scheduledTasks = this.processDocumentItems(
            structuredOutput.items as DocumentListItem[],
            startDate,
            reminders
          );
          break;

        case 'status':
          scheduledTasks = this.processStatusItems(
            structuredOutput.items as StatusItem[],
            startDate,
            reminders
          );
          break;

        default:
          throw new Error(`Unknown output type: ${structuredOutput.type}`);
      }

      // Generate calendar events and Google tasks
      const calendarEvents = this.generateCalendarEvents(scheduledTasks, timeZone);
      const googleTasks = this.generateGoogleTasks(scheduledTasks);

      // Calculate summary
      const dates = scheduledTasks.map(t => t.endDate);
      const earliestStart = new Date(Math.min(...scheduledTasks.map(t => t.startDate.getTime())));
      const latestEnd = new Date(Math.max(...dates.map(d => d.getTime())));
      const totalDays = Math.ceil((latestEnd.getTime() - earliestStart.getTime()) / (1000 * 60 * 60 * 24));

      const result: TaskSchedulerOutput = {
        calendarEvents,
        googleTasks,
        scheduledTasks,
        summary: {
          totalEvents: calendarEvents.length,
          totalTasks: googleTasks.length,
          startDate: earliestStart,
          endDate: latestEnd,
          totalDays
        }
      };

      logger.info('Task Scheduler completed', {
        userId: context.user_id,
        events: calendarEvents.length,
        tasks: googleTasks.length,
        totalDays
      });

      return result;

    } catch (error: any) {
      logger.error('Task Scheduler error', { error: error.message, userId: context.user_id });
      throw error;
    }
  }

  /**
   * Process timeline items into scheduled tasks
   */
  private processTimelineItems(
    items: TimelineItem[],
    startDate: Date,
    reminders: TaskReminder[]
  ): ScheduledTask[] {
    const tasks: ScheduledTask[] = [];
    let currentDate = new Date(startDate);

    // Sort by dependencies and priority
    const sortedItems = this.sortByDependencies(items);

    for (const item of sortedItems) {
      const taskStartDate = new Date(currentDate);
      const taskEndDate = this.addDays(taskStartDate, item.estimatedDays);

      tasks.push({
        id: uuidv4(),
        title: item.title,
        description: this.buildDescription(item),
        startDate: taskStartDate,
        endDate: taskEndDate,
        category: item.category,
        priority: item.priority || 'medium',
        dependencies: item.dependencies || [],
        reminders,
        metadata: {
          authority: item.authority,
          documentsRequired: item.documentsRequired,
          estimatedDays: item.estimatedDays
        }
      });

      // Move current date forward for next task
      currentDate = new Date(taskEndDate);
    }

    return tasks;
  }

  /**
   * Process compliance items into scheduled tasks
   */
  private processComplianceItems(
    items: ComplianceListItem[],
    startDate: Date,
    reminders: TaskReminder[]
  ): ScheduledTask[] {
    const tasks: ScheduledTask[] = [];
    let currentDate = new Date(startDate);

    // Filter only pending items
    const pendingItems = items.filter(i => i.status === 'pending' || i.status === 'in_progress');

    for (const item of pendingItems) {
      // Calculate end date from deadline or default to 7 days
      let taskEndDate: Date;
      if (item.deadline) {
        taskEndDate = new Date(item.deadline);
      } else {
        taskEndDate = this.addDays(currentDate, 7);
      }

      tasks.push({
        id: uuidv4(),
        title: `Complete: ${item.title}`,
        description: this.buildComplianceDescription(item),
        startDate: new Date(currentDate),
        endDate: taskEndDate,
        category: item.category,
        priority: this.determinePriority(taskEndDate),
        dependencies: [],
        reminders,
        metadata: {
          authority: item.authority,
          estimatedCost: item.estimatedCost,
          documentsRequired: item.documentsRequired,
          status: item.status
        }
      });

      currentDate = this.addDays(currentDate, 2); // Stagger start dates
    }

    return tasks;
  }

  /**
   * Process document items into scheduled tasks
   */
  private processDocumentItems(
    items: DocumentListItem[],
    startDate: Date,
    reminders: TaskReminder[]
  ): ScheduledTask[] {
    const tasks: ScheduledTask[] = [];
    let currentDate = new Date(startDate);

    // Filter missing documents
    const missingDocs = items.filter(i => i.status === 'missing' || i.status === 'expired');

    for (const item of missingDocs) {
      let taskEndDate: Date;
      if (item.deadline) {
        taskEndDate = new Date(item.deadline);
      } else {
        taskEndDate = this.addDays(currentDate, 5);
      }

      tasks.push({
        id: uuidv4(),
        title: `Obtain: ${item.title}`,
        description: `Required for: ${item.requiredFor.join(', ')}\n${item.description || ''}`,
        startDate: new Date(currentDate),
        endDate: taskEndDate,
        category: item.category,
        priority: this.determinePriority(taskEndDate),
        dependencies: [],
        reminders,
        metadata: {
          requiredFor: item.requiredFor,
          status: item.status
        }
      });

      currentDate = this.addDays(currentDate, 1);
    }

    return tasks;
  }

  /**
   * Process status items into scheduled tasks
   */
  private processStatusItems(
    items: StatusItem[],
    startDate: Date,
    reminders: TaskReminder[]
  ): ScheduledTask[] {
    const tasks: ScheduledTask[] = [];
    let currentDate = new Date(startDate);

    // Filter non-completed items
    const actionItems = items.filter(i => i.status !== 'completed');

    for (const item of actionItems) {
      let taskEndDate: Date;
      if (item.dueDate) {
        taskEndDate = new Date(item.dueDate);
      } else {
        taskEndDate = this.addDays(currentDate, 7);
      }

      tasks.push({
        id: uuidv4(),
        title: item.title,
        description: item.description || '',
        startDate: new Date(currentDate),
        endDate: taskEndDate,
        category: item.category,
        priority: item.status === 'overdue' ? 'high' : 'medium',
        dependencies: [],
        reminders,
        metadata: {
          status: item.status,
          dueDate: item.dueDate
        }
      });

      currentDate = this.addDays(currentDate, 1);
    }

    return tasks;
  }

  /**
   * Generate Google Calendar events from scheduled tasks
   */
  private generateCalendarEvents(tasks: ScheduledTask[], timeZone: string): GoogleCalendarEvent[] {
    return tasks.map(task => {
      const reminderOverrides = task.reminders.map(r => ({
        method: r.method as 'email' | 'popup',
        minutes: r.minutesBefore
      }));

      return {
        summary: task.title,
        description: task.description,
        start: {
          date: this.formatDateOnly(task.endDate),  // Due date as all-day event
          timeZone
        },
        end: {
          date: this.formatDateOnly(this.addDays(task.endDate, 1)),
          timeZone
        },
        reminders: {
          useDefault: false,
          overrides: reminderOverrides
        },
        colorId: this.getColorIdByPriority(task.priority)
      };
    });
  }

  /**
   * Generate Google Tasks from scheduled tasks
   */
  private generateGoogleTasks(tasks: ScheduledTask[]): GoogleTask[] {
    return tasks.map(task => ({
      title: task.title,
      notes: task.description,
      due: task.endDate.toISOString(),
      status: 'needsAction'
    }));
  }

  /**
   * Sort items by dependencies using topological sort
   */
  private sortByDependencies(items: TimelineItem[]): TimelineItem[] {
    const itemMap = new Map<string, TimelineItem>();
    items.forEach(item => itemMap.set(item.title, item));

    const sorted: TimelineItem[] = [];
    const visited = new Set<string>();
    const visiting = new Set<string>();

    const visit = (item: TimelineItem) => {
      if (visited.has(item.title)) return;
      if (visiting.has(item.title)) return; // Circular dependency

      visiting.add(item.title);

      // Visit dependencies first
      if (item.dependencies) {
        for (const dep of item.dependencies) {
          const depItem = itemMap.get(dep);
          if (depItem) visit(depItem);
        }
      }

      visiting.delete(item.title);
      visited.add(item.title);
      sorted.push(item);
    };

    items.forEach(item => visit(item));
    return sorted;
  }

  /**
   * Add days to a date
   */
  private addDays(date: Date, days: number): Date {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
  }

  /**
   * Format date as YYYY-MM-DD for all-day events
   */
  private formatDateOnly(date: Date): string {
    return date.toISOString().split('T')[0];
  }

  /**
   * Build description for timeline item
   */
  private buildDescription(item: TimelineItem): string {
    let desc = item.description || '';
    
    if (item.authority) {
      desc += `\n\nAuthority: ${item.authority}`;
    }
    
    if (item.documentsRequired && item.documentsRequired.length > 0) {
      desc += `\n\nDocuments Required:\n- ${item.documentsRequired.join('\n- ')}`;
    }

    return desc.trim();
  }

  /**
   * Build description for compliance item
   */
  private buildComplianceDescription(item: ComplianceListItem): string {
    let desc = item.description || '';
    
    desc += `\n\nAuthority: ${item.authority}`;
    
    if (item.estimatedCost) {
      desc += `\nEstimated Cost: ${item.estimatedCost.currency} ${item.estimatedCost.min} - ${item.estimatedCost.max}`;
    }
    
    if (item.documentsRequired && item.documentsRequired.length > 0) {
      desc += `\n\nDocuments Required:\n- ${item.documentsRequired.join('\n- ')}`;
    }

    return desc.trim();
  }

  /**
   * Determine priority based on due date
   */
  private determinePriority(dueDate: Date): 'high' | 'medium' | 'low' {
    const daysUntilDue = Math.ceil((dueDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    
    if (daysUntilDue <= 7) return 'high';
    if (daysUntilDue <= 30) return 'medium';
    return 'low';
  }

  /**
   * Get Google Calendar color ID based on priority
   */
  private getColorIdByPriority(priority: 'high' | 'medium' | 'low'): string {
    switch (priority) {
      case 'high': return '11';   // Red
      case 'medium': return '5';  // Yellow
      case 'low': return '10';    // Green
      default: return '1';        // Blue
    }
  }
}

export default new TaskSchedulerAgent();
