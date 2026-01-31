'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { 
  CheckCircle2,
  Circle,
  Clock,
  AlertTriangle,
  ListTodo,
  Filter,
  ChevronDown
} from 'lucide-react';
import { TodoList, TodoItem } from '@/hooks/useDashboard';

interface TodoListCardProps {
  data: TodoList | null | undefined;
  onCompleteTodo?: (todoId: string) => Promise<{ success: boolean; error?: string }>;
}

const categoryColors = {
  document: 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300',
  registration: 'bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300',
  compliance: 'bg-green-100 text-green-700 dark:bg-green-900/50 dark:text-green-300',
  platform: 'bg-orange-100 text-orange-700 dark:bg-orange-900/50 dark:text-orange-300',
  other: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
};

const priorityIcons = {
  low: { color: 'text-gray-400', label: 'Low' },
  medium: { color: 'text-blue-500', label: 'Medium' },
  high: { color: 'text-orange-500', label: 'High' },
  critical: { color: 'text-red-500', label: 'Critical' },
};

type FilterType = 'all' | 'pending' | 'in_progress' | 'completed' | 'blocked';

export function TodoListCard({ data, onCompleteTodo }: TodoListCardProps) {
  const [filter, setFilter] = useState<FilterType>('all');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [completingTodo, setCompletingTodo] = useState<string | null>(null);

  if (!data) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 border border-gray-100 dark:border-gray-700"
      >
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 bg-gray-200 dark:bg-gray-700 rounded-lg flex items-center justify-center">
            <ListTodo className="w-5 h-5 text-gray-400" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">To-Do List</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">No data available</p>
          </div>
        </div>
        <div className="flex items-center justify-center h-48">
          <p className="text-gray-500">Sync dashboard to see your tasks.</p>
        </div>
      </motion.div>
    );
  }

  const items = data.items || [];
  const filteredItems = items.filter((item) => {
    if (filter === 'all') return true;
    return item.status === filter;
  });

  const handleComplete = async (todoId: string) => {
    if (!onCompleteTodo) return;
    
    setCompletingTodo(todoId);
    const result = await onCompleteTodo(todoId);
    setCompletingTodo(null);
    
    if (!result.success) {
      console.error('Failed to complete todo:', result.error);
    }
  };

  const getStatusIcon = (status: TodoItem['status'], todoId: string) => {
    if (completingTodo === todoId) {
      return <Clock className="w-5 h-5 text-blue-500 animate-spin" />;
    }
    
    switch (status) {
      case 'completed':
        return <CheckCircle2 className="w-5 h-5 text-green-500" />;
      case 'in_progress':
        return <Clock className="w-5 h-5 text-blue-500" />;
      case 'blocked':
        return <AlertTriangle className="w-5 h-5 text-red-500" />;
      default:
        return (
          <button
            onClick={() => handleComplete(todoId)}
            className="group"
            disabled={!onCompleteTodo}
          >
            <Circle className="w-5 h-5 text-gray-400 group-hover:text-green-500 transition-colors cursor-pointer" />
          </button>
        );
    }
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
          <div className="w-10 h-10 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-lg flex items-center justify-center">
            <ListTodo className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              To-Do List
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {data.pendingCount} pending • {data.overdueCount > 0 && (
                <span className="text-red-500">{data.overdueCount} overdue</span>
              )}
            </p>
          </div>
        </div>

        {/* Filter Dropdown */}
        <div className="relative">
          <button
            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            className="flex items-center gap-2 px-3 py-2 text-sm bg-gray-100 dark:bg-gray-700 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
          >
            <Filter className="w-4 h-4" />
            <span className="capitalize">{filter}</span>
            <ChevronDown className="w-4 h-4" />
          </button>
          
          {isDropdownOpen && (
            <div className="absolute right-0 mt-2 w-40 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 z-10">
              {(['all', 'pending', 'in_progress', 'completed', 'blocked'] as FilterType[]).map((f) => (
                <button
                  key={f}
                  onClick={() => {
                    setFilter(f);
                    setIsDropdownOpen(false);
                  }}
                  className={`w-full text-left px-4 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-700 first:rounded-t-lg last:rounded-b-lg ${
                    filter === f ? 'bg-gray-100 dark:bg-gray-700 font-medium' : ''
                  }`}
                >
                  {f.replace('_', ' ').charAt(0).toUpperCase() + f.replace('_', ' ').slice(1)}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      <div className="mb-6">
        <div className="flex justify-between items-center mb-2">
          <span className="text-sm text-gray-500 dark:text-gray-400">
            Progress
          </span>
          <span className="text-sm font-medium text-gray-900 dark:text-white">
            {data.completedCount}/{data.totalCount} ({data.completionPercentage}%)
          </span>
        </div>
        <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${data.completionPercentage}%` }}
            transition={{ duration: 0.5 }}
            className="h-2.5 rounded-full bg-gradient-to-r from-cyan-500 to-blue-600"
          />
        </div>
      </div>

      {/* Todo Items */}
      <div className="space-y-3 max-h-96 overflow-y-auto">
        {filteredItems.length === 0 ? (
          <div className="text-center py-8 text-gray-500 dark:text-gray-400">
            <ListTodo className="w-12 h-12 mx-auto mb-3 opacity-50" />
            <p>No items match this filter</p>
          </div>
        ) : (
          filteredItems.map((item, idx) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: idx * 0.05 }}
              className={`flex items-start gap-3 p-4 rounded-lg border ${
                item.status === 'completed'
                  ? 'bg-gray-50 dark:bg-gray-800/50 border-gray-100 dark:border-gray-700 opacity-75'
                  : item.status === 'blocked'
                  ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800'
                  : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700'
              }`}
            >
              {/* Status Icon */}
              <div className="mt-0.5">
                {getStatusIcon(item.status, item.id)}
              </div>

              {/* Content */}
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <h4 className={`text-sm font-medium ${
                    item.status === 'completed'
                      ? 'text-gray-500 line-through'
                      : 'text-gray-900 dark:text-white'
                  }`}>
                    {item.title}
                  </h4>
                  <span className={`flex-shrink-0 text-xs px-2 py-0.5 rounded ${categoryColors[item.category]}`}>
                    {item.category}
                  </span>
                </div>

                {item.description && (
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 line-clamp-2">
                    {item.description}
                  </p>
                )}

                <div className="flex items-center gap-3 mt-2">
                  {/* Priority */}
                  <span className={`text-xs ${priorityIcons[item.priority].color}`}>
                    ● {priorityIcons[item.priority].label}
                  </span>

                  {/* Due Date */}
                  {item.dueDate && (
                    <span className={`text-xs ${
                      new Date(item.dueDate) < new Date() && item.status !== 'completed'
                        ? 'text-red-500'
                        : 'text-gray-500 dark:text-gray-400'
                    }`}>
                      Due: {new Date(item.dueDate).toLocaleDateString()}
                    </span>
                  )}

                  {/* Estimated Time */}
                  {item.estimatedTime && (
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      ~{item.estimatedTime}
                    </span>
                  )}
                </div>

                {/* Related Compliance */}
                {item.relatedCompliance && (
                  <p className="text-xs text-blue-600 dark:text-blue-400 mt-2">
                    Related: {item.relatedCompliance}
                  </p>
                )}
              </div>
            </motion.div>
          ))
        )}
      </div>
    </motion.div>
  );
}

export default TodoListCard;
