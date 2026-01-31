import axios, { AxiosError } from 'axios';
import {
  GoogleOAuthTokens,
  GoogleUserInfo,
  GoogleOAuthStatus,
  GoogleCalendarEvent,
  GoogleCalendarEventResponse,
  GoogleTask,
  GoogleTaskResponse,
  GoogleTaskList,
  GoogleSyncError,
  GoogleSyncErrorCode
} from '../types/google';
import logger from '../utils/logger';

/**
 * Google OAuth & API Service
 * Handles OAuth flow and all Google API interactions
 * 
 * SECURITY: Tokens are never exposed to frontend
 */
class GoogleOAuthService {
  private readonly GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
  private readonly GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
  private readonly GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v2/userinfo';
  private readonly GOOGLE_CALENDAR_API = 'https://www.googleapis.com/calendar/v3';
  private readonly GOOGLE_TASKS_API = 'https://tasks.googleapis.com/tasks/v1';

  private readonly SCOPES = [
    'https://www.googleapis.com/auth/calendar',
    'https://www.googleapis.com/auth/calendar.events',
    'https://www.googleapis.com/auth/tasks',
    'https://www.googleapis.com/auth/userinfo.email',
    'https://www.googleapis.com/auth/userinfo.profile'
  ];

  // In-memory token storage (in production, use encrypted database storage)
  private tokenStorage: Map<string, GoogleOAuthTokens> = new Map();

  private get clientId(): string {
    return process.env.GOOGLE_CLIENT_ID || '';
  }

  private get clientSecret(): string {
    return process.env.GOOGLE_CLIENT_SECRET || '';
  }

  private get redirectUri(): string {
    return process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3001/api/auth/google/callback';
  }

  /**
   * Generate OAuth authorization URL
   */
  getAuthorizationUrl(userId: string, sessionId: string): string {
    if (!this.clientId) {
      throw new Error('Google OAuth not configured. Missing GOOGLE_CLIENT_ID.');
    }

    const state = Buffer.from(JSON.stringify({ userId, sessionId })).toString('base64');

    const params = new URLSearchParams({
      client_id: this.clientId,
      redirect_uri: this.redirectUri,
      response_type: 'code',
      scope: this.SCOPES.join(' '),
      access_type: 'offline',
      prompt: 'consent',
      state
    });

    return `${this.GOOGLE_AUTH_URL}?${params.toString()}`;
  }

  /**
   * Exchange authorization code for tokens
   */
  async exchangeCodeForTokens(code: string, state: string): Promise<{ tokens: GoogleOAuthTokens; userInfo: GoogleUserInfo }> {
    try {
      // Decode state to get userId and sessionId
      const { userId } = JSON.parse(Buffer.from(state, 'base64').toString('utf-8'));

      const response = await axios.post(this.GOOGLE_TOKEN_URL, {
        code,
        client_id: this.clientId,
        client_secret: this.clientSecret,
        redirect_uri: this.redirectUri,
        grant_type: 'authorization_code'
      });

      const tokens: GoogleOAuthTokens = {
        access_token: response.data.access_token,
        refresh_token: response.data.refresh_token,
        token_type: response.data.token_type,
        expiry_date: Date.now() + (response.data.expires_in * 1000),
        scope: response.data.scope
      };

      // Store tokens
      this.tokenStorage.set(userId, tokens);

      // Get user info
      const userInfo = await this.getUserInfo(tokens.access_token);

      logger.info('Google OAuth tokens exchanged successfully', { userId, email: userInfo.email });

      return { tokens, userInfo };

    } catch (error: any) {
      logger.error('Failed to exchange OAuth code', { error: error.message });
      throw this.handleGoogleError(error);
    }
  }

  /**
   * Get user info from Google
   */
  private async getUserInfo(accessToken: string): Promise<GoogleUserInfo> {
    const response = await axios.get(this.GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });

    return response.data;
  }

  /**
   * Refresh access token if expired
   */
  async refreshTokenIfNeeded(userId: string): Promise<string> {
    const tokens = this.tokenStorage.get(userId);
    
    if (!tokens) {
      throw this.createError(GoogleSyncErrorCode.UNAUTHORIZED, 'No tokens found for user', false);
    }

    // Check if token is expired (with 5 minute buffer)
    if (tokens.expiry_date > Date.now() + 300000) {
      return tokens.access_token;
    }

    if (!tokens.refresh_token) {
      throw this.createError(GoogleSyncErrorCode.TOKEN_EXPIRED, 'Token expired and no refresh token available', false);
    }

    try {
      const response = await axios.post(this.GOOGLE_TOKEN_URL, {
        refresh_token: tokens.refresh_token,
        client_id: this.clientId,
        client_secret: this.clientSecret,
        grant_type: 'refresh_token'
      });

      const newTokens: GoogleOAuthTokens = {
        ...tokens,
        access_token: response.data.access_token,
        expiry_date: Date.now() + (response.data.expires_in * 1000)
      };

      this.tokenStorage.set(userId, newTokens);
      logger.info('Google OAuth token refreshed', { userId });

      return newTokens.access_token;

    } catch (error: any) {
      logger.error('Failed to refresh token', { error: error.message, userId });
      throw this.handleGoogleError(error);
    }
  }

  /**
   * Check if user has valid Google OAuth connection
   */
  async getOAuthStatus(userId: string): Promise<GoogleOAuthStatus> {
    const tokens = this.tokenStorage.get(userId);

    if (!tokens) {
      return { isConnected: false };
    }

    try {
      const accessToken = await this.refreshTokenIfNeeded(userId);
      const userInfo = await this.getUserInfo(accessToken);

      return {
        isConnected: true,
        email: userInfo.email,
        scopes: tokens.scope.split(' '),
        expiresAt: new Date(tokens.expiry_date)
      };
    } catch (error) {
      return { isConnected: false };
    }
  }

  /**
   * Revoke Google OAuth connection
   */
  async revokeConnection(userId: string): Promise<void> {
    const tokens = this.tokenStorage.get(userId);

    if (tokens) {
      try {
        await axios.post(`https://oauth2.googleapis.com/revoke?token=${tokens.access_token}`);
      } catch (error) {
        // Token might already be invalid, continue with cleanup
      }
      this.tokenStorage.delete(userId);
      logger.info('Google OAuth connection revoked', { userId });
    }
  }

  // ============================================
  // GOOGLE CALENDAR API METHODS
  // ============================================

  /**
   * Create a calendar event
   */
  async createCalendarEvent(
    userId: string,
    event: GoogleCalendarEvent,
    calendarId: string = 'primary'
  ): Promise<GoogleCalendarEventResponse> {
    const accessToken = await this.refreshTokenIfNeeded(userId);

    try {
      const response = await axios.post(
        `${this.GOOGLE_CALENDAR_API}/calendars/${calendarId}/events`,
        event,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          }
        }
      );

      logger.info('Calendar event created', { userId, eventId: response.data.id, summary: event.summary });
      return response.data;

    } catch (error: any) {
      logger.error('Failed to create calendar event', { error: error.message, userId });
      throw this.handleGoogleError(error);
    }
  }

  /**
   * Update a calendar event
   */
  async updateCalendarEvent(
    userId: string,
    eventId: string,
    event: Partial<GoogleCalendarEvent>,
    calendarId: string = 'primary'
  ): Promise<GoogleCalendarEventResponse> {
    const accessToken = await this.refreshTokenIfNeeded(userId);

    try {
      const response = await axios.patch(
        `${this.GOOGLE_CALENDAR_API}/calendars/${calendarId}/events/${eventId}`,
        event,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          }
        }
      );

      logger.info('Calendar event updated', { userId, eventId });
      return response.data;

    } catch (error: any) {
      logger.error('Failed to update calendar event', { error: error.message, userId });
      throw this.handleGoogleError(error);
    }
  }

  /**
   * Delete a calendar event
   */
  async deleteCalendarEvent(
    userId: string,
    eventId: string,
    calendarId: string = 'primary'
  ): Promise<void> {
    const accessToken = await this.refreshTokenIfNeeded(userId);

    try {
      await axios.delete(
        `${this.GOOGLE_CALENDAR_API}/calendars/${calendarId}/events/${eventId}`,
        {
          headers: { Authorization: `Bearer ${accessToken}` }
        }
      );

      logger.info('Calendar event deleted', { userId, eventId });

    } catch (error: any) {
      logger.error('Failed to delete calendar event', { error: error.message, userId });
      throw this.handleGoogleError(error);
    }
  }

  // ============================================
  // GOOGLE TASKS API METHODS
  // ============================================

  /**
   * Get or create a task list
   */
  async getOrCreateTaskList(userId: string, listName: string): Promise<GoogleTaskList> {
    const accessToken = await this.refreshTokenIfNeeded(userId);

    try {
      // First, try to find existing list
      const listResponse = await axios.get(
        `${this.GOOGLE_TASKS_API}/users/@me/lists`,
        {
          headers: { Authorization: `Bearer ${accessToken}` }
        }
      );

      const existingList = listResponse.data.items?.find(
        (list: GoogleTaskList) => list.title === listName
      );

      if (existingList) {
        logger.info('Using existing task list', { userId, listId: existingList.id, listName });
        return existingList;
      }

      // Create new list
      const createResponse = await axios.post(
        `${this.GOOGLE_TASKS_API}/users/@me/lists`,
        { title: listName },
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          }
        }
      );

      logger.info('Task list created', { userId, listId: createResponse.data.id, listName });
      return createResponse.data;

    } catch (error: any) {
      logger.error('Failed to get/create task list', { error: error.message, userId });
      throw this.handleGoogleError(error);
    }
  }

  /**
   * Create a task
   */
  async createTask(
    userId: string,
    task: GoogleTask,
    taskListId: string
  ): Promise<GoogleTaskResponse> {
    const accessToken = await this.refreshTokenIfNeeded(userId);

    try {
      const response = await axios.post(
        `${this.GOOGLE_TASKS_API}/lists/${taskListId}/tasks`,
        task,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          }
        }
      );

      logger.info('Task created', { userId, taskId: response.data.id, title: task.title });
      return response.data;

    } catch (error: any) {
      logger.error('Failed to create task', { error: error.message, userId });
      throw this.handleGoogleError(error);
    }
  }

  /**
   * Update a task
   */
  async updateTask(
    userId: string,
    taskId: string,
    task: Partial<GoogleTask>,
    taskListId: string
  ): Promise<GoogleTaskResponse> {
    const accessToken = await this.refreshTokenIfNeeded(userId);

    try {
      const response = await axios.patch(
        `${this.GOOGLE_TASKS_API}/lists/${taskListId}/tasks/${taskId}`,
        task,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          }
        }
      );

      logger.info('Task updated', { userId, taskId });
      return response.data;

    } catch (error: any) {
      logger.error('Failed to update task', { error: error.message, userId });
      throw this.handleGoogleError(error);
    }
  }

  /**
   * Delete a task
   */
  async deleteTask(
    userId: string,
    taskId: string,
    taskListId: string
  ): Promise<void> {
    const accessToken = await this.refreshTokenIfNeeded(userId);

    try {
      await axios.delete(
        `${this.GOOGLE_TASKS_API}/lists/${taskListId}/tasks/${taskId}`,
        {
          headers: { Authorization: `Bearer ${accessToken}` }
        }
      );

      logger.info('Task deleted', { userId, taskId });

    } catch (error: any) {
      logger.error('Failed to delete task', { error: error.message, userId });
      throw this.handleGoogleError(error);
    }
  }

  // ============================================
  // ERROR HANDLING
  // ============================================

  private handleGoogleError(error: AxiosError | any): GoogleSyncError {
    if (error.response) {
      const status = error.response.status;
      const data = error.response.data;

      switch (status) {
        case 401:
          return this.createError(GoogleSyncErrorCode.UNAUTHORIZED, 'Google authorization failed', false);
        case 403:
          if (data?.error?.message?.includes('quota')) {
            return this.createError(GoogleSyncErrorCode.QUOTA_EXCEEDED, 'Google API quota exceeded', true, 60000);
          }
          return this.createError(GoogleSyncErrorCode.PERMISSION_DENIED, 'Permission denied', false);
        case 404:
          return this.createError(GoogleSyncErrorCode.NOT_FOUND, 'Resource not found', false);
        case 429:
          return this.createError(GoogleSyncErrorCode.QUOTA_EXCEEDED, 'Rate limit exceeded', true, 30000);
        default:
          return this.createError(GoogleSyncErrorCode.INTERNAL_ERROR, data?.error?.message || 'Google API error', true);
      }
    }

    if (error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED') {
      return this.createError(GoogleSyncErrorCode.NETWORK_ERROR, 'Network error connecting to Google', true, 5000);
    }

    return this.createError(GoogleSyncErrorCode.INTERNAL_ERROR, error.message || 'Unknown error', false);
  }

  private createError(
    code: GoogleSyncErrorCode,
    message: string,
    retryable: boolean,
    retryAfterMs?: number
  ): GoogleSyncError {
    return { code, message, retryable, retryAfterMs };
  }

  /**
   * Check if Google OAuth is configured
   */
  isConfigured(): boolean {
    return !!(this.clientId && this.clientSecret);
  }
}

export default new GoogleOAuthService();
