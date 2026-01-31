'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useTheme } from '@/components/ThemeProvider';
import useDashboard from '@/hooks/useDashboard';
import {
  BusinessOverviewCard,
  ComplianceScoreCard,
  TimelineCard,
  TodoListCard,
  DocumentsChecklistCard,
  ChatSummaryCard,
  RiskHeatmapCard,
  ChangesCard
} from '@/components/dashboard';
import {
  RefreshCw,
  ArrowLeft,
  Sun,
  Moon,
  LayoutDashboard,
  MessageSquare,
  Clock,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  TrendingUp,
  Loader2
} from 'lucide-react';

export default function DashboardPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const {
    snapshot,
    isLoading,
    isSyncing,
    error,
    syncStatus,
    fetchDashboard,
    syncDashboard,
    fetchSyncStatus,
    completeTodo
  } = useDashboard();

  const [showChanges, setShowChanges] = useState(false);
  const [lastSyncResult, setLastSyncResult] = useState<any>(null);

  // Fetch dashboard on mount (allow both authenticated and guest users)
  useEffect(() => {
    // Fetch dashboard data regardless of auth status
    // The API will handle auth and return appropriate data
    if (status !== 'loading') {
      fetchDashboard();
      fetchSyncStatus();
    }
  }, [status, fetchDashboard, fetchSyncStatus]);

  // Handle sync
  const handleSync = async () => {
    const result = await syncDashboard(undefined, false);
    if (result.success && result.changes) {
      setLastSyncResult(result);
      setShowChanges(true);
    }
  };

  // Handle force sync
  const handleForceSync = async () => {
    const result = await syncDashboard(undefined, true);
    if (result.success && result.changes) {
      setLastSyncResult(result);
      setShowChanges(true);
    }
  };

  if (status === 'loading' || isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-purple-50/20 dark:from-gray-900 dark:via-gray-900 dark:to-gray-800 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-emerald-500 animate-spin mx-auto mb-4" />
          <p className="text-gray-600 dark:text-gray-400">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-purple-50/20 dark:from-gray-900 dark:via-gray-900 dark:to-gray-800">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/80 dark:bg-gray-800/80 backdrop-blur-xl border-b border-gray-200/60 dark:border-gray-700/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Left */}
            <div className="flex items-center gap-4">
              <Link
                href="/"
                className="flex items-center gap-2 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white transition-colors"
              >
                <ArrowLeft className="w-5 h-5" />
                <span className="hidden sm:inline">Back to Chat</span>
              </Link>
              
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-gradient-to-br from-violet-500 to-purple-600 rounded-xl flex items-center justify-center">
                  <LayoutDashboard className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h1 className="text-lg font-semibold text-gray-900 dark:text-white">
                    Dashboard
                  </h1>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    AI-Synced from Chat
                  </p>
                </div>
              </div>
            </div>

            {/* Right */}
            <div className="flex items-center gap-3">
              {/* Sync Status */}
              {syncStatus && (
                <div className="hidden sm:flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
                  <Clock className="w-4 h-4" />
                  {syncStatus.lastSyncedAt ? (
                    <span>Last sync: {new Date(syncStatus.lastSyncedAt).toLocaleString()}</span>
                  ) : (
                    <span>Never synced</span>
                  )}
                  {syncStatus.syncRecommended && (
                    <span className="flex items-center gap-1 text-orange-500">
                      <AlertCircle className="w-4 h-4" />
                      Sync recommended
                    </span>
                  )}
                </div>
              )}

              {/* Sync Button */}
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleSync}
                disabled={isSyncing}
                className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 text-white rounded-xl font-medium shadow-lg hover:shadow-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <RefreshCw className={`w-5 h-5 ${isSyncing ? 'animate-spin' : ''}`} />
                {isSyncing ? 'Syncing...' : 'Sync Dashboard'}
              </motion.button>

              {/* Theme Toggle */}
              <button
                onClick={toggleTheme}
                className="w-10 h-10 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl flex items-center justify-center text-gray-500 dark:text-gray-400 transition-colors"
              >
                {theme === 'light' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Error State */}
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 p-4 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded-xl"
          >
            <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
              <AlertCircle className="w-5 h-5" />
              <span>{error}</span>
            </div>
          </motion.div>
        )}

        {/* Changes Popup */}
        <AnimatePresence>
          {showChanges && lastSyncResult?.changes && (
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="mb-6"
            >
              <ChangesCard data={lastSyncResult.changes} />
              <button
                onClick={() => setShowChanges(false)}
                className="mt-2 text-sm text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
              >
                Dismiss
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Empty State */}
        {!snapshot && !isLoading && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center py-20"
          >
            <div className="w-24 h-24 mx-auto mb-6 bg-gradient-to-br from-violet-100 to-purple-100 dark:from-violet-900/30 dark:to-purple-900/30 rounded-3xl flex items-center justify-center">
              <Sparkles className="w-12 h-12 text-violet-500" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
              No Dashboard Data Yet
            </h2>
            <p className="text-gray-600 dark:text-gray-400 max-w-md mx-auto mb-8">
              Start chatting with LaunchPad AI to build your business profile, explore compliances, 
              and plan your timeline. Then click "Sync Dashboard" to see your progress here.
            </p>
            <div className="flex items-center justify-center gap-4">
              <Link
                href="/"
                className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white rounded-xl font-medium shadow-lg hover:shadow-xl transition-all"
              >
                <MessageSquare className="w-5 h-5" />
                Start Chatting
              </Link>
              <button
                onClick={handleForceSync}
                disabled={isSyncing}
                className="flex items-center gap-2 px-6 py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 rounded-xl font-medium hover:bg-gray-50 dark:hover:bg-gray-700 transition-all"
              >
                <RefreshCw className={`w-5 h-5 ${isSyncing ? 'animate-spin' : ''}`} />
                Force Sync
              </button>
            </div>
          </motion.div>
        )}

        {/* Dashboard Grid */}
        {snapshot && (
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
            {/* Row 1 - Business Overview & Compliance Score */}
            {snapshot.businessOverview && (
              <div className="lg:col-span-1">
                <BusinessOverviewCard data={snapshot.businessOverview} />
              </div>
            )}
            
            {snapshot.complianceScore && (
              <div className="lg:col-span-1">
                <ComplianceScoreCard data={snapshot.complianceScore} />
              </div>
            )}

            {/* Risk Heatmap */}
            {snapshot.riskHeatmap && (
              <div className="lg:col-span-1 xl:col-span-1">
                <RiskHeatmapCard data={snapshot.riskHeatmap} />
              </div>
            )}

            {/* Timeline - Full Width */}
            {snapshot.timeline && (
              <div className="lg:col-span-2 xl:col-span-2">
                <TimelineCard data={snapshot.timeline} />
              </div>
            )}

            {/* To-Do List */}
            {snapshot.todos && (
              <div className="lg:col-span-1">
                <TodoListCard data={snapshot.todos} onCompleteTodo={completeTodo} />
              </div>
            )}

            {/* Documents Checklist - Full Width on Large */}
            {snapshot.documents && (
              <div className="lg:col-span-2">
                <DocumentsChecklistCard data={snapshot.documents} />
              </div>
            )}

            {/* Chat Summary - Full Width */}
            {snapshot.chatSummary && (
              <div className="lg:col-span-2 xl:col-span-3">
                <ChatSummaryCard data={snapshot.chatSummary} />
              </div>
            )}
          </div>
        )}

        {/* No Data Fallback Cards */}
        {snapshot && !snapshot.businessOverview && !snapshot.timeline && !snapshot.todos && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-center py-12"
          >
            <div className="w-20 h-20 mx-auto mb-4 bg-gray-100 dark:bg-gray-800 rounded-2xl flex items-center justify-center">
              <TrendingUp className="w-10 h-10 text-gray-400" />
            </div>
            <h3 className="text-lg font-semibold text-gray-700 dark:text-gray-300 mb-2">
              Dashboard Synced Successfully
            </h3>
            <p className="text-gray-500 dark:text-gray-400 max-w-md mx-auto">
              No structured data found in your conversations yet. Continue chatting about your business 
              to populate your dashboard with actionable insights.
            </p>
          </motion.div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-gray-200 dark:border-gray-700 py-6 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center text-sm text-gray-500 dark:text-gray-400">
          <p>Dashboard data is generated from your chat conversations. Click "Sync Dashboard" to update.</p>
          <p className="mt-1">
            <span className="text-emerald-500">●</span> Sync is user-triggered only — your data stays fresh when you want it.
          </p>
        </div>
      </footer>
    </div>
  );
}
