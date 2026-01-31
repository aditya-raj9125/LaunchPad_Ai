/**
 * Local Dashboard Store
 * Stores dashboard data in-memory and persists to local JSON files
 * This removes the dependency on Supabase for dashboard functionality
 */

import * as fs from 'fs';
import * as path from 'path';
import logger from '../utils/logger';

// Dashboard snapshot type for local storage (dates are stored as strings in JSON)
export interface DashboardSnapshot {
  id: string;
  userId: string;
  snapshotId: string;
  version: number;
  businessOverview: any;
  timeline: any;
  todos: any;
  documents: any;
  complianceScore: any;
  chatSummary: any;
  riskHeatmap: any;
  generatedAt: string;
  lastSyncedAt?: string;
  artifactsUsed: string[];
  changesSinceLastSync?: any;
}

export interface ChatArtifact {
  id: string;
  userId: string;
  sessionId: string;
  artifactType: string;
  content: any;
  extractedAt: string;
  processed: boolean;
}

class LocalDashboardStore {
  private dataDir: string;
  private dashboardsDir: string;
  private artifactsDir: string;
  
  // In-memory cache
  private dashboards: Map<string, DashboardSnapshot> = new Map();
  private artifacts: Map<string, ChatArtifact[]> = new Map();

  constructor() {
    this.dataDir = path.join(process.cwd(), 'data');
    this.dashboardsDir = path.join(this.dataDir, 'dashboards');
    this.artifactsDir = path.join(this.dataDir, 'artifacts');
    
    this.ensureDirectories();
    this.loadFromDisk();
  }

  /**
   * Ensure data directories exist
   */
  private ensureDirectories(): void {
    try {
      if (!fs.existsSync(this.dataDir)) {
        fs.mkdirSync(this.dataDir, { recursive: true });
      }
      if (!fs.existsSync(this.dashboardsDir)) {
        fs.mkdirSync(this.dashboardsDir, { recursive: true });
      }
      if (!fs.existsSync(this.artifactsDir)) {
        fs.mkdirSync(this.artifactsDir, { recursive: true });
      }
      logger.info('Local dashboard store directories initialized', { dataDir: this.dataDir });
    } catch (error: any) {
      logger.error('Failed to create data directories', { error: error.message });
    }
  }

  /**
   * Load existing data from disk on startup
   */
  private loadFromDisk(): void {
    try {
      // Load dashboards
      const dashboardFiles = fs.readdirSync(this.dashboardsDir).filter(f => f.endsWith('.json'));
      for (const file of dashboardFiles) {
        const data = JSON.parse(fs.readFileSync(path.join(this.dashboardsDir, file), 'utf-8'));
        this.dashboards.set(data.userId, data);
      }
      
      // Load artifacts
      const artifactFiles = fs.readdirSync(this.artifactsDir).filter(f => f.endsWith('.json'));
      for (const file of artifactFiles) {
        const userId = file.replace('.json', '');
        const data = JSON.parse(fs.readFileSync(path.join(this.artifactsDir, file), 'utf-8'));
        this.artifacts.set(userId, data);
      }
      
      logger.info('Local dashboard store loaded', { 
        dashboards: this.dashboards.size, 
        artifactUsers: this.artifacts.size 
      });
    } catch (error: any) {
      logger.warn('Error loading local dashboard data', { error: error.message });
    }
  }

  /**
   * Save dashboard to disk
   */
  private saveDashboardToDisk(userId: string, dashboard: DashboardSnapshot): void {
    try {
      const filePath = path.join(this.dashboardsDir, `${userId}.json`);
      fs.writeFileSync(filePath, JSON.stringify(dashboard, null, 2));
    } catch (error: any) {
      logger.error('Failed to save dashboard to disk', { userId, error: error.message });
    }
  }

  /**
   * Save artifacts to disk
   */
  private saveArtifactsToDisk(userId: string, artifacts: ChatArtifact[]): void {
    try {
      const filePath = path.join(this.artifactsDir, `${userId}.json`);
      fs.writeFileSync(filePath, JSON.stringify(artifacts, null, 2));
    } catch (error: any) {
      logger.error('Failed to save artifacts to disk', { userId, error: error.message });
    }
  }

  // ========================
  // Dashboard Operations
  // ========================

  /**
   * Get dashboard for user
   */
  getDashboard(userId: string): DashboardSnapshot | null {
    return this.dashboards.get(userId) || null;
  }

  /**
   * Save dashboard for user
   */
  saveDashboard(userId: string, dashboard: DashboardSnapshot): void {
    this.dashboards.set(userId, dashboard);
    this.saveDashboardToDisk(userId, dashboard);
    logger.info('Dashboard saved', { userId, snapshotId: dashboard.snapshotId });
  }

  /**
   * Delete dashboard for user
   */
  deleteDashboard(userId: string): void {
    this.dashboards.delete(userId);
    try {
      const filePath = path.join(this.dashboardsDir, `${userId}.json`);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch (error: any) {
      logger.error('Failed to delete dashboard file', { userId, error: error.message });
    }
  }

  // ========================
  // Artifact Operations
  // ========================

  /**
   * Get artifacts for user
   */
  getArtifacts(userId: string, sessionId?: string): ChatArtifact[] {
    const userArtifacts = this.artifacts.get(userId) || [];
    if (sessionId) {
      return userArtifacts.filter(a => a.sessionId === sessionId);
    }
    return userArtifacts;
  }

  /**
   * Get unprocessed artifacts for user
   */
  getUnprocessedArtifacts(userId: string): ChatArtifact[] {
    const userArtifacts = this.artifacts.get(userId) || [];
    return userArtifacts.filter(a => !a.processed);
  }

  /**
   * Add artifact for user
   */
  addArtifact(userId: string, artifact: ChatArtifact): void {
    const userArtifacts = this.artifacts.get(userId) || [];
    userArtifacts.push(artifact);
    this.artifacts.set(userId, userArtifacts);
    this.saveArtifactsToDisk(userId, userArtifacts);
    logger.debug('Artifact added', { userId, artifactId: artifact.id, type: artifact.artifactType });
  }

  /**
   * Mark artifacts as processed
   */
  markArtifactsProcessed(userId: string, artifactIds: string[]): void {
    const userArtifacts = this.artifacts.get(userId) || [];
    for (const artifact of userArtifacts) {
      if (artifactIds.includes(artifact.id)) {
        artifact.processed = true;
      }
    }
    this.artifacts.set(userId, userArtifacts);
    this.saveArtifactsToDisk(userId, userArtifacts);
  }

  /**
   * Get artifact count for user
   */
  getArtifactCount(userId: string): { total: number; processed: number; pending: number } {
    const userArtifacts = this.artifacts.get(userId) || [];
    const processed = userArtifacts.filter(a => a.processed).length;
    return {
      total: userArtifacts.length,
      processed,
      pending: userArtifacts.length - processed
    };
  }

  /**
   * Clear all artifacts for user
   */
  clearArtifacts(userId: string): void {
    this.artifacts.delete(userId);
    try {
      const filePath = path.join(this.artifactsDir, `${userId}.json`);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch (error: any) {
      logger.error('Failed to delete artifacts file', { userId, error: error.message });
    }
  }

  // ========================
  // Utility Methods
  // ========================

  /**
   * Get last sync time for user
   */
  getLastSyncTime(userId: string): string | null {
    const dashboard = this.dashboards.get(userId);
    return dashboard?.generatedAt || null;
  }

  /**
   * Check if sync is recommended
   */
  isSyncRecommended(userId: string): boolean {
    const pending = this.getUnprocessedArtifacts(userId).length;
    return pending > 0;
  }

  /**
   * Get sync status for user
   */
  getSyncStatus(userId: string): {
    lastSyncedAt: string | null;
    pendingArtifacts: number;
    totalArtifacts: number;
    syncRecommended: boolean;
  } {
    const counts = this.getArtifactCount(userId);
    return {
      lastSyncedAt: this.getLastSyncTime(userId),
      pendingArtifacts: counts.pending,
      totalArtifacts: counts.total,
      syncRecommended: counts.pending > 0
    };
  }
}

// Export singleton instance
export const localDashboardStore = new LocalDashboardStore();
export default localDashboardStore;
