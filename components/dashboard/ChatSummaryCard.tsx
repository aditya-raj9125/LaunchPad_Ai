'use client';

import { motion } from 'framer-motion';
import { 
  MessageSquare,
  Lightbulb,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ThumbsUp
} from 'lucide-react';
import { ChatSummary, Decision, ActionItem, Blocker } from '@/hooks/useDashboard';

interface ChatSummaryCardProps {
  data: ChatSummary | null | undefined;
}

const impactColors = {
  low: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400',
  medium: 'bg-blue-100 text-blue-600 dark:bg-blue-900/50 dark:text-blue-400',
  high: 'bg-orange-100 text-orange-600 dark:bg-orange-900/50 dark:text-orange-400',
};

const severityColors = {
  low: 'border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-800/50',
  medium: 'border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-900/30',
  high: 'border-orange-200 bg-orange-50 dark:border-orange-800 dark:bg-orange-900/30',
  critical: 'border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-900/30',
};

export function ChatSummaryCard({ data }: ChatSummaryCardProps) {
  if (!data) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 border border-gray-100 dark:border-gray-700"
      >
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 bg-gray-200 dark:bg-gray-700 rounded-lg flex items-center justify-center">
            <MessageSquare className="w-5 h-5 text-gray-400" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Chat Summary</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">No data available</p>
          </div>
        </div>
        <div className="flex items-center justify-center h-48">
          <p className="text-gray-500">Sync dashboard to see chat insights.</p>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 border border-gray-100 dark:border-gray-700"
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-teal-500 to-emerald-600 rounded-lg flex items-center justify-center">
            <MessageSquare className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              Chat Summary
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              AI-generated insights from your conversations
            </p>
          </div>
        </div>
      </div>

      {/* Key Insights */}
      {data.insights && data.insights.length > 0 && (
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-3">
            <Lightbulb className="w-4 h-4 text-yellow-500" />
            <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300">
              Key Insights
            </h4>
          </div>
          <ul className="space-y-2">
            {data.insights.slice(0, 4).map((insight, idx) => (
              <motion.li
                key={idx}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: idx * 0.1 }}
                className="flex items-start gap-2 text-sm text-gray-600 dark:text-gray-400"
              >
                <span className="text-yellow-500 mt-1">•</span>
                <span>{insight}</span>
              </motion.li>
            ))}
          </ul>
        </div>
      )}

      {/* Conversation Highlights */}
      {data.conversationHighlights && data.conversationHighlights.length > 0 && (
        <div className="mb-6 p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
          <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            💬 Highlights
          </h4>
          <ul className="space-y-2">
            {data.conversationHighlights.slice(0, 3).map((highlight, idx) => (
              <li
                key={idx}
                className="text-sm text-gray-600 dark:text-gray-400 italic"
              >
                "{highlight}"
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Key Decisions */}
      {data.keyDecisions && data.keyDecisions.length > 0 && (
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-3">
            <ThumbsUp className="w-4 h-4 text-green-500" />
            <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300">
              Decisions Made ({data.keyDecisions.length})
            </h4>
          </div>
          <div className="space-y-2">
            {data.keyDecisions.slice(0, 3).map((decision) => (
              <div
                key={decision.id}
                className="flex items-center justify-between p-3 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800"
              >
                <div className="flex-1">
                  <p className="text-sm text-gray-800 dark:text-gray-200">
                    {decision.description}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    {decision.relatedTopic} • {new Date(decision.madeAt).toLocaleDateString()}
                  </p>
                </div>
                <span className={`text-xs px-2 py-1 rounded ${impactColors[decision.impact]}`}>
                  {decision.impact} impact
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Action Items */}
      {data.actionItems && data.actionItems.length > 0 && (
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-3">
            <ArrowRight className="w-4 h-4 text-blue-500" />
            <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300">
              Action Items ({data.actionItems.filter(a => a.status !== 'completed').length} pending)
            </h4>
          </div>
          <div className="space-y-2">
            {data.actionItems.slice(0, 4).map((action) => (
              <div
                key={action.id}
                className={`flex items-center gap-3 p-3 rounded-lg border ${
                  action.status === 'completed'
                    ? 'bg-gray-50 border-gray-200 dark:bg-gray-800/50 dark:border-gray-700 opacity-60'
                    : 'bg-blue-50 border-blue-200 dark:bg-blue-900/20 dark:border-blue-800'
                }`}
              >
                <CheckCircle2 className={`w-5 h-5 ${
                  action.status === 'completed' ? 'text-green-500' : 'text-gray-300'
                }`} />
                <div className="flex-1">
                  <p className={`text-sm ${
                    action.status === 'completed' 
                      ? 'text-gray-500 line-through' 
                      : 'text-gray-800 dark:text-gray-200'
                  }`}>
                    {action.description}
                  </p>
                  {action.suggestedDeadline && action.status !== 'completed' && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      Suggested by: {new Date(action.suggestedDeadline).toLocaleDateString()}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Blockers */}
      {data.blockers && data.blockers.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle className="w-4 h-4 text-red-500" />
            <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300">
              Blockers ({data.blockers.length})
            </h4>
          </div>
          <div className="space-y-2">
            {data.blockers.map((blocker) => (
              <div
                key={blocker.id}
                className={`p-3 rounded-lg border ${severityColors[blocker.severity]}`}
              >
                <p className="text-sm text-gray-800 dark:text-gray-200">
                  {blocker.description}
                </p>
                {blocker.suggestedResolution && (
                  <p className="text-xs text-gray-600 dark:text-gray-400 mt-2">
                    💡 Suggestion: {blocker.suggestedResolution}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Generated At */}
      <div className="mt-6 pt-4 border-t border-gray-100 dark:border-gray-700">
        <p className="text-xs text-gray-400">
          Generated {new Date(data.generatedAt).toLocaleString()}
        </p>
      </div>
    </motion.div>
  );
}

export default ChatSummaryCard;
