'use client';

import { motion } from 'framer-motion';
import { 
  GitCompare,
  Plus,
  Minus,
  Edit3,
  Clock
} from 'lucide-react';
import { ChangeLog, Change } from '@/hooks/useDashboard';

interface ChangesCardProps {
  data: ChangeLog | null | undefined;
}

const changeTypeIcons = {
  added: { icon: Plus, color: 'text-green-500', bg: 'bg-green-100 dark:bg-green-900/50' },
  modified: { icon: Edit3, color: 'text-blue-500', bg: 'bg-blue-100 dark:bg-blue-900/50' },
  removed: { icon: Minus, color: 'text-red-500', bg: 'bg-red-100 dark:bg-red-900/50' },
};

export function ChangesCard({ data }: ChangesCardProps) {
  // Handle null/undefined data
  if (!data || !data.changes) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 border border-gray-100 dark:border-gray-700"
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 bg-gradient-to-br from-violet-500 to-purple-600 rounded-lg flex items-center justify-center">
            <GitCompare className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              What Changed
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              No changes to display
            </p>
          </div>
        </div>
      </motion.div>
    );
  }

  const changes = data.changes || [];
  const addedCount = changes.filter(c => c.type === 'added').length;
  const modifiedCount = changes.filter(c => c.type === 'modified').length;
  const removedCount = changes.filter(c => c.type === 'removed').length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 border border-gray-100 dark:border-gray-700"
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-violet-500 to-purple-600 rounded-lg flex items-center justify-center">
            <GitCompare className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              What Changed
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Since last sync
            </p>
          </div>
        </div>
      </div>

      {/* Summary */}
      <div className="p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg mb-4">
        <p className="text-sm text-gray-700 dark:text-gray-300">
          {data.summary}
        </p>
      </div>

      {/* Change Stats */}
      <div className="flex items-center gap-4 mb-4">
        <div className="flex items-center gap-2">
          <Plus className="w-4 h-4 text-green-500" />
          <span className="text-sm font-medium text-gray-900 dark:text-white">{addedCount}</span>
          <span className="text-xs text-gray-500">added</span>
        </div>
        <div className="flex items-center gap-2">
          <Edit3 className="w-4 h-4 text-blue-500" />
          <span className="text-sm font-medium text-gray-900 dark:text-white">{modifiedCount}</span>
          <span className="text-xs text-gray-500">modified</span>
        </div>
        <div className="flex items-center gap-2">
          <Minus className="w-4 h-4 text-red-500" />
          <span className="text-sm font-medium text-gray-900 dark:text-white">{removedCount}</span>
          <span className="text-xs text-gray-500">removed</span>
        </div>
      </div>

      {/* Changes List */}
      {changes.length > 0 ? (
        <div className="space-y-2 max-h-60 overflow-y-auto">
          {changes.map((change, idx) => {
            const changeType = changeTypeIcons[change.type];
            const ChangeIcon = changeType.icon;
            
            return (
              <motion.div
                key={idx}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: idx * 0.05 }}
                className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg"
              >
                <div className={`w-6 h-6 rounded-full flex items-center justify-center ${changeType.bg}`}>
                  <ChangeIcon className={`w-3 h-3 ${changeType.color}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-800 dark:text-gray-200">
                    {change.description}
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-xs text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded">
                      {change.category}
                    </span>
                    <span className="text-xs text-gray-400">
                      {new Date(change.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      ) : (
        <div className="text-center py-6 text-gray-500 dark:text-gray-400">
          <GitCompare className="w-10 h-10 mx-auto mb-2 opacity-50" />
          <p className="text-sm">No changes detected</p>
        </div>
      )}

      {/* Sync Times */}
      <div className="flex items-center justify-between mt-4 pt-4 border-t border-gray-100 dark:border-gray-700">
        <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
          <Clock className="w-3 h-3" />
          <span>Last: {new Date(data.lastSyncedAt).toLocaleString()}</span>
        </div>
        <div className="text-xs text-gray-500 dark:text-gray-400">
          Current: {new Date(data.currentSyncAt).toLocaleString()}
        </div>
      </div>
    </motion.div>
  );
}

export default ChangesCard;
