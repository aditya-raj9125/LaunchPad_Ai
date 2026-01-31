import { Router, Request, Response } from 'express';
import googleOAuthService from '../services/googleOAuthService';
import { googleOAuthRepo, userSyncPreferencesRepo, syncRecordRepo } from '../database/repositories';
import logger from '../utils/logger';

const router = Router();

/**
 * Google OAuth Routes
 * Handles OAuth flow and sync management for Google Calendar/Tasks
 */

/**
 * GET /api/google/auth/url
 * Get the Google OAuth authorization URL
 */
router.get('/auth/url', async (req: Request, res: Response) => {
  try {
    const userId = req.query.userId as string;
    const sessionId = req.query.sessionId as string;

    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }

    if (!googleOAuthService.isConfigured()) {
      return res.status(503).json({ 
        error: 'Google OAuth not configured',
        message: 'Please configure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET environment variables'
      });
    }

    const authUrl = googleOAuthService.getAuthorizationUrl(userId, sessionId || '');
    
    res.json({ authUrl });
  } catch (error: any) {
    logger.error('Error generating auth URL', { error: error.message });
    res.status(500).json({ error: 'Failed to generate authorization URL' });
  }
});

/**
 * GET /api/google/auth/callback
 * OAuth callback endpoint - handles the authorization code exchange
 */
router.get('/auth/callback', async (req: Request, res: Response) => {
  try {
    const { code, state, error } = req.query;

    if (error) {
      logger.warn('OAuth error returned', { error });
      return res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:3000'}/auth/google/error?error=${error}`);
    }

    if (!code || !state) {
      return res.status(400).json({ error: 'Missing code or state parameter' });
    }

    // Exchange code for tokens
    const { tokens, userInfo } = await googleOAuthService.exchangeCodeForTokens(
      code as string,
      state as string
    );

    // Decode state to get userId
    const { userId, sessionId } = JSON.parse(Buffer.from(state as string, 'base64').toString('utf-8'));

    // Store tokens in database
    try {
      await googleOAuthRepo.saveTokens(userId, tokens, userInfo.email);
    } catch (dbError) {
      logger.warn('Failed to save tokens to database, using in-memory storage', { error: dbError });
    }

    logger.info('Google OAuth successful', { userId, email: userInfo.email });

    // Redirect back to frontend with success
    const redirectUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/auth/google/success?email=${encodeURIComponent(userInfo.email)}`;
    res.redirect(redirectUrl);

  } catch (error: any) {
    logger.error('OAuth callback error', { error: error.message });
    res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:3000'}/auth/google/error?error=token_exchange_failed`);
  }
});

/**
 * GET /api/google/status
 * Check Google OAuth connection status for a user
 */
router.get('/status', async (req: Request, res: Response) => {
  try {
    const userId = req.query.userId as string;

    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }

    const status = await googleOAuthService.getOAuthStatus(userId);
    
    res.json(status);
  } catch (error: any) {
    logger.error('Error checking OAuth status', { error: error.message });
    res.status(500).json({ error: 'Failed to check OAuth status' });
  }
});

/**
 * POST /api/google/disconnect
 * Disconnect Google OAuth for a user
 */
router.post('/disconnect', async (req: Request, res: Response) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }

    await googleOAuthService.revokeConnection(userId);

    // Also delete from database
    try {
      await googleOAuthRepo.deleteTokens(userId);
    } catch (dbError) {
      logger.warn('Failed to delete tokens from database', { error: dbError });
    }

    res.json({ success: true, message: 'Google connection revoked successfully' });
  } catch (error: any) {
    logger.error('Error disconnecting Google', { error: error.message });
    res.status(500).json({ error: 'Failed to disconnect Google account' });
  }
});

/**
 * GET /api/google/sync/records
 * Get sync records for a user
 */
router.get('/sync/records', async (req: Request, res: Response) => {
  try {
    const userId = req.query.userId as string;
    const limit = parseInt(req.query.limit as string) || 50;

    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }

    const records = await syncRecordRepo.getSyncRecordsByUser(userId, limit);
    
    res.json({ records });
  } catch (error: any) {
    logger.error('Error fetching sync records', { error: error.message });
    res.status(500).json({ error: 'Failed to fetch sync records' });
  }
});

/**
 * GET /api/google/preferences
 * Get user sync preferences
 */
router.get('/preferences', async (req: Request, res: Response) => {
  try {
    const userId = req.query.userId as string;

    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }

    let preferences = await userSyncPreferencesRepo.getPreferences(userId);

    // Return default preferences if none exist
    if (!preferences) {
      preferences = {
        userId,
        defaultReminderMinutes: [1440, 60],
        defaultSyncTarget: 'both',
        autoSyncEnabled: false,
        taskListName: 'MSME Compliance Tasks',
        calendarId: 'primary',
        timeZone: 'Asia/Kolkata',
        createdAt: new Date(),
        updatedAt: new Date()
      };
    }

    res.json(preferences);
  } catch (error: any) {
    logger.error('Error fetching preferences', { error: error.message });
    res.status(500).json({ error: 'Failed to fetch preferences' });
  }
});

/**
 * PUT /api/google/preferences
 * Update user sync preferences
 */
router.put('/preferences', async (req: Request, res: Response) => {
  try {
    const { userId, ...updates } = req.body;

    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }

    // Get existing preferences or create defaults
    let preferences = await userSyncPreferencesRepo.getPreferences(userId);
    
    const newPreferences = {
      userId,
      defaultReminderMinutes: updates.defaultReminderMinutes || preferences?.defaultReminderMinutes || [1440, 60],
      defaultSyncTarget: updates.defaultSyncTarget || preferences?.defaultSyncTarget || 'both',
      autoSyncEnabled: updates.autoSyncEnabled ?? preferences?.autoSyncEnabled ?? false,
      taskListName: updates.taskListName || preferences?.taskListName || 'MSME Compliance Tasks',
      calendarId: updates.calendarId || preferences?.calendarId || 'primary',
      timeZone: updates.timeZone || preferences?.timeZone || 'Asia/Kolkata',
      createdAt: preferences?.createdAt || new Date(),
      updatedAt: new Date()
    };

    const savedPreferences = await userSyncPreferencesRepo.savePreferences(newPreferences);
    
    res.json(savedPreferences);
  } catch (error: any) {
    logger.error('Error saving preferences', { error: error.message });
    res.status(500).json({ error: 'Failed to save preferences' });
  }
});

/**
 * DELETE /api/google/sync/records/:recordId
 * Delete a sync record (for undo functionality)
 */
router.delete('/sync/records/:recordId', async (req: Request, res: Response) => {
  try {
    const { recordId } = req.params;
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }

    // Note: In a real implementation, you would also delete the corresponding
    // calendar event or task from Google. This requires the googleIntegrationAgent.
    
    await syncRecordRepo.deleteSyncRecord(recordId);
    
    res.json({ success: true, message: 'Sync record deleted' });
  } catch (error: any) {
    logger.error('Error deleting sync record', { error: error.message });
    res.status(500).json({ error: 'Failed to delete sync record' });
  }
});

export default router;
