'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Flag,
  Milestone as MilestoneIcon
} from 'lucide-react';
import { TimelineView, TimelinePhase, TimelineTask, Milestone } from '@/hooks/useDashboard';

interface TimelineCardProps {
  data: TimelineView | null | undefined;
}

const statusColors = {
  not_started: 'bg-gray-200 dark:bg-gray-700',
  in_progress: 'bg-blue-500',
  completed: 'bg-green-500',
  blocked: 'bg-red-500',
  pending: 'bg-gray-200 dark:bg-gray-700',
  achieved: 'bg-emerald-500',
  missed: 'bg-red-500',
};

const priorityColors = {
  low: 'text-gray-500 bg-gray-100 dark:bg-gray-800',
  medium: 'text-blue-600 bg-blue-100 dark:bg-blue-900/50',
  high: 'text-orange-600 bg-orange-100 dark:bg-orange-900/50',
  critical: 'text-red-600 bg-red-100 dark:bg-red-900/50',
};

export function TimelineCard({ data }: TimelineCardProps) {
  const [expandedPhases, setExpandedPhases] = useState<Set<string>>(new Set());

  if (!data) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 border border-gray-100 dark:border-gray-700"
      >
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 bg-gray-200 dark:bg-gray-700 rounded-lg flex items-center justify-center">
            <Calendar className="w-5 h-5 text-gray-400" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Timeline</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">No data available</p>
          </div>
        </div>
        <div className="flex items-center justify-center h-48">
          <p className="text-gray-500">Sync dashboard to see your timeline.</p>
        </div>
      </motion.div>
    );
  }

  const togglePhase = (phaseId: string) => {
    const newExpanded = new Set(expandedPhases);
    if (newExpanded.has(phaseId)) {
      newExpanded.delete(phaseId);
    } else {
      newExpanded.add(phaseId);
    }
    setExpandedPhases(newExpanded);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 border border-gray-100 dark:border-gray-700"
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-pink-600 rounded-lg flex items-center justify-center">
            <Calendar className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              Timeline
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Week {data.currentWeek} of {data.totalWeeks}
            </p>
          </div>
        </div>
        
        {/* Overall Progress */}
        <div className="text-right">
          <div className="text-2xl font-bold text-gray-900 dark:text-white">
            {data.overallProgress}%
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">Complete</p>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="mb-6">
        <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-3">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${data.overallProgress}%` }}
            transition={{ duration: 0.5 }}
            className="h-3 rounded-full bg-gradient-to-r from-purple-500 to-pink-600"
          />
        </div>
      </div>

      {/* Milestones */}
      {data.milestones && data.milestones.length > 0 && (
        <div className="mb-6">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase mb-3">
            Milestones
          </p>
          <div className="flex gap-2 overflow-x-auto pb-2">
            {data.milestones.map((milestone) => (
              <div
                key={milestone.id}
                className={`flex-shrink-0 px-3 py-2 rounded-lg border ${
                  milestone.status === 'achieved'
                    ? 'border-green-200 bg-green-50 dark:border-green-800 dark:bg-green-900/30'
                    : milestone.status === 'missed'
                    ? 'border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-900/30'
                    : 'border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-800'
                }`}
              >
                <div className="flex items-center gap-2">
                  <MilestoneIcon className={`w-4 h-4 ${
                    milestone.status === 'achieved'
                      ? 'text-green-600 dark:text-green-400'
                      : milestone.status === 'missed'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-gray-500'
                  }`} />
                  <span className="text-sm font-medium text-gray-800 dark:text-gray-200">
                    {milestone.name}
                  </span>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  Week {milestone.week}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Phases */}
      <div className="space-y-3">
        <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
          Phases
        </p>
        
        {data.phases?.map((phase) => (
          <div
            key={phase.id}
            className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden"
          >
            {/* Phase Header */}
            <button
              onClick={() => togglePhase(phase.id)}
              className="w-full flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-800/50 hover:bg-gray-100 dark:hover:bg-gray-700/50 transition-colors"
            >
              <div className="flex items-center gap-3">
                {expandedPhases.has(phase.id) ? (
                  <ChevronDown className="w-5 h-5 text-gray-500" />
                ) : (
                  <ChevronRight className="w-5 h-5 text-gray-500" />
                )}
                <div className={`w-3 h-3 rounded-full ${statusColors[phase.status]}`} />
                <span className="font-medium text-gray-900 dark:text-white">
                  {phase.name}
                </span>
                <span className="text-sm text-gray-500 dark:text-gray-400">
                  Week {phase.weekStart}-{phase.weekEnd}
                </span>
              </div>
              
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  {(phase.tasks || []).filter(t => t.status === 'completed').length}/{(phase.tasks || []).length} tasks
                </span>
              </div>
            </button>

            {/* Phase Tasks */}
            <AnimatePresence>
              {expandedPhases.has(phase.id) && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden"
                >
                  <div className="p-4 space-y-3 bg-white dark:bg-gray-800">
                    {phase.tasks?.map((task) => (
                      <div
                        key={task.id}
                        className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg"
                      >
                        {/* Task Status Icon */}
                        {task.status === 'completed' ? (
                          <CheckCircle2 className="w-5 h-5 text-green-500 mt-0.5" />
                        ) : task.status === 'in_progress' ? (
                          <Clock className="w-5 h-5 text-blue-500 mt-0.5" />
                        ) : task.status === 'blocked' ? (
                          <AlertTriangle className="w-5 h-5 text-red-500 mt-0.5" />
                        ) : (
                          <Circle className="w-5 h-5 text-gray-400 mt-0.5" />
                        )}

                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <span className={`text-sm font-medium ${
                              task.status === 'completed'
                                ? 'text-gray-500 line-through'
                                : 'text-gray-900 dark:text-white'
                            }`}>
                              {task.name}
                            </span>
                            <span className={`text-xs px-2 py-0.5 rounded ${priorityColors[task.priority]}`}>
                              {task.priority}
                            </span>
                          </div>
                          
                          {task.description && (
                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                              {task.description}
                            </p>
                          )}

                          <div className="flex items-center gap-4 mt-2">
                            <span className="text-xs text-gray-500 dark:text-gray-400">
                              Week {task.week}
                            </span>
                            {task.estimatedCost && (
                              <span className="text-xs text-gray-500 dark:text-gray-400">
                                ₹{task.estimatedCost.toLocaleString()}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))}
      </div>
    </motion.div>
  );
}

export default TimelineCard;
