import { Router, Request, Response } from 'express';
import dashboardSyncAgent from '../agents/dashboardSyncAgent';
import { asyncHandler } from '../middleware';
import logger from '../utils/logger';
import { DashboardSyncRequest, DashboardExportOptions } from '../types/dashboard';
import localDashboardStore from '../services/localDashboardStore';

const router = Router();

/**
 * Optional auth middleware - allows guest users
 */
const optionalAuthMiddleware = (req: Request, res: Response, next: Function) => {
  const userId = req.headers['x-user-id'] as string || 'guest';
  (req as any).userId = userId;
  next();
};

/**
 * POST /api/dashboard/sync
 * Sync dashboard - triggered by "Sync Dashboard" button
 * This is the main endpoint that generates dashboard from chat artifacts
 */
router.post(
  '/sync',
  optionalAuthMiddleware,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = (req as any).userId;
    const { sessionId, forceFullSync } = req.body;

    logger.info('Dashboard sync requested', { userId, forceFullSync });

    const request: DashboardSyncRequest = {
      userId,
      sessionId,
      forceFullSync: forceFullSync || false
    };

    const result = await dashboardSyncAgent.syncDashboard(request);

    if (result.success) {
      // The sync agent already saves to local store with proper date conversion
      // Just return the result
      res.json({
        success: true,
        data: {
          snapshot: result.snapshot,
          snapshotId: result.snapshotId,
          syncDuration: result.syncDuration,
          artifactsProcessed: result.artifactsProcessed,
          changes: result.changes
        }
      });
    } else {
      res.status(500).json({
        success: false,
        error: result.error || 'Dashboard sync failed'
      });
    }
  })
);

/**
 * GET /api/dashboard
 * Get latest dashboard snapshot for user (from local storage)
 */
router.get(
  '/',
  optionalAuthMiddleware,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = (req as any).userId;

    logger.info('Dashboard fetch requested', { userId });

    try {
      const dashboard = localDashboardStore.getDashboard(userId);

      if (!dashboard) {
        // No snapshot exists, return empty state
        return res.json({
          success: true,
          data: {
            hasSnapshot: false,
            message: 'No dashboard data yet. Start chatting and click "Sync Dashboard" to generate your dashboard.'
          }
        });
      }

      res.json({
        success: true,
        data: {
          hasSnapshot: true,
          snapshot: dashboard
        }
      });

    } catch (error: any) {
      logger.error('Error fetching dashboard', { userId, error: error.message });
      res.status(500).json({
        success: false,
        error: 'Failed to fetch dashboard'
      });
    }
  })
);

/**
 * GET /api/dashboard/sync-status
 * Get sync status (last synced, pending artifacts count)
 */
router.get(
  '/sync-status',
  optionalAuthMiddleware,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = (req as any).userId;

    const status = localDashboardStore.getSyncStatus(userId);

    res.json({
      success: true,
      data: status
    });
  })
);

/**
 * GET /api/dashboard/history
 * Get dashboard snapshot history for user (simplified for local storage)
 */
router.get(
  '/history',
  optionalAuthMiddleware,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = (req as any).userId;

    try {
      const dashboard = localDashboardStore.getDashboard(userId);
      
      if (!dashboard) {
        return res.json({
          success: true,
          data: []
        });
      }

      // Return current snapshot as history (local store keeps only latest)
      const history = [{
        id: dashboard.id,
        snapshotId: dashboard.snapshotId,
        version: dashboard.version,
        generatedAt: dashboard.generatedAt,
        complianceScore: dashboard.complianceScore?.score || 0
      }];

      res.json({
        success: true,
        data: history
      });

    } catch (error: any) {
      logger.error('Error fetching dashboard history', { userId, error: error.message });
      res.status(500).json({
        success: false,
        error: 'Failed to fetch dashboard history'
      });
    }
  })
);

/**
 * GET /api/dashboard/snapshot/:snapshotId
 * Get specific dashboard snapshot by ID
 */
router.get(
  '/snapshot/:snapshotId',
  optionalAuthMiddleware,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = (req as any).userId;
    const { snapshotId } = req.params;

    try {
      const dashboard = localDashboardStore.getDashboard(userId);

      if (!dashboard || dashboard.snapshotId !== snapshotId) {
        return res.status(404).json({
          success: false,
          error: 'Snapshot not found'
        });
      }

      res.json({
        success: true,
        data: dashboard
      });

    } catch (error: any) {
      logger.error('Error fetching snapshot', { userId, snapshotId, error: error.message });
      res.status(500).json({
        success: false,
        error: 'Failed to fetch snapshot'
      });
    }
  })
);

/**
 * POST /api/dashboard/export
 * Export dashboard in specified format
 */
router.post(
  '/export',
  optionalAuthMiddleware,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = (req as any).userId;
    const options: DashboardExportOptions = req.body;

    logger.info('Dashboard export requested', { userId, format: options.format });

    try {
      const snapshot = localDashboardStore.getDashboard(userId);

      if (!snapshot) {
        return res.status(404).json({
          success: false,
          error: 'No dashboard data to export'
        });
      }

      // For now, only support JSON export
      if (options.format === 'json') {
        const exportData = {
          exportedAt: new Date().toISOString(),
          version: snapshot.version,
          sections: {} as any
        };

        // Include requested sections
        for (const section of options.sections) {
          switch (section) {
            case 'overview':
              exportData.sections.businessOverview = snapshot.businessOverview;
              break;
            case 'timeline':
              exportData.sections.timeline = snapshot.timeline;
              break;
            case 'todos':
              exportData.sections.todos = snapshot.todos;
              break;
            case 'documents':
              exportData.sections.documents = snapshot.documents;
              break;
            case 'compliance':
              exportData.sections.complianceScore = snapshot.complianceScore;
              break;
            case 'summary':
              exportData.sections.chatSummary = snapshot.chatSummary;
              break;
            case 'risks':
              exportData.sections.riskHeatmap = snapshot.riskHeatmap;
              break;
          }
        }

        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename="dashboard-export-${new Date().toISOString().split('T')[0]}.json"`);
        return res.json(exportData);
      }

      // PDF export would require additional library
      if (options.format === 'pdf') {
        return res.status(501).json({
          success: false,
          error: 'PDF export not yet implemented'
        });
      }

      res.status(400).json({
        success: false,
        error: `Unsupported export format: ${options.format}`
      });

    } catch (error: any) {
      logger.error('Error exporting dashboard', { userId, error: error.message });
      res.status(500).json({
        success: false,
        error: 'Failed to export dashboard'
      });
    }
  })
);

/**
 * POST /api/dashboard/todos/:todoId/complete
 * Mark a todo item as complete
 */
router.post(
  '/todos/:todoId/complete',
  optionalAuthMiddleware,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = (req as any).userId;
    const { todoId } = req.params;

    logger.info('Todo completion requested', { userId, todoId });

    try {
      const snapshot = localDashboardStore.getDashboard(userId);

      if (!snapshot) {
        return res.status(404).json({
          success: false,
          error: 'No dashboard found'
        });
      }

      // Update todo in snapshot
      const todos = snapshot.todos;
      
      if (!todos || !todos.items) {
        return res.status(404).json({
          success: false,
          error: 'No todos found'
        });
      }

      const todoIndex = todos.items.findIndex((t: any) => t.id === todoId);

      if (todoIndex === -1) {
        return res.status(404).json({
          success: false,
          error: 'Todo not found'
        });
      }

      todos.items[todoIndex].status = 'completed';
      todos.items[todoIndex].completedAt = new Date().toISOString();
      todos.completedCount = todos.items.filter((t: any) => t.status === 'completed').length;
      todos.completionPercentage = Math.round((todos.completedCount / todos.totalCount) * 100);

      // Save updated snapshot
      snapshot.todos = todos;
      localDashboardStore.saveDashboard(userId, snapshot);

      res.json({
        success: true,
        data: {
          todoId,
          status: 'completed',
          completionPercentage: todos.completionPercentage
        }
      });

    } catch (error: any) {
      logger.error('Error completing todo', { userId, todoId, error: error.message });
      res.status(500).json({
        success: false,
        error: 'Failed to complete todo'
      });
    }
  })
);

/**
 * GET /api/dashboard/artifacts
 * Get all chat artifacts (from local storage)
 */
router.get(
  '/artifacts',
  optionalAuthMiddleware,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = (req as any).userId;
    const type = req.query.type as string;

    try {
      let artifacts = localDashboardStore.getArtifacts(userId);
      
      if (type) {
        artifacts = artifacts.filter(a => a.artifactType === type);
      }

      res.json({
        success: true,
        data: artifacts.slice(0, 50) // Limit to 50
      });

    } catch (error: any) {
      logger.error('Error fetching artifacts', { userId, error: error.message });
      res.status(500).json({
        success: false,
        error: 'Failed to fetch artifacts'
      });
    }
  })
);

/**
 * POST /api/dashboard/artifacts
 * Store a new chat artifact (called from chat processing)
 */
router.post(
  '/artifacts',
  optionalAuthMiddleware,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = (req as any).userId;
    const { sessionId, artifactType, content } = req.body;

    try {
      const artifact = {
        id: `art_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        userId,
        sessionId: sessionId || 'default',
        artifactType,
        content,
        extractedAt: new Date().toISOString(),
        processed: false
      };

      localDashboardStore.addArtifact(userId, artifact);

      res.json({
        success: true,
        data: { artifactId: artifact.id }
      });

    } catch (error: any) {
      logger.error('Error storing artifact', { userId, error: error.message });
      res.status(500).json({
        success: false,
        error: 'Failed to store artifact'
      });
    }
  })
);

/**
 * DELETE /api/dashboard
 * Clear dashboard data for user
 */
router.delete(
  '/',
  optionalAuthMiddleware,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = (req as any).userId;

    try {
      localDashboardStore.deleteDashboard(userId);
      localDashboardStore.clearArtifacts(userId);

      res.json({
        success: true,
        message: 'Dashboard data cleared'
      });

    } catch (error: any) {
      logger.error('Error clearing dashboard', { userId, error: error.message });
      res.status(500).json({
        success: false,
        error: 'Failed to clear dashboard'
      });
    }
  })
);

export default router;
