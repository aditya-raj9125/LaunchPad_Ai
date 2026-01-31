'use client';

import { motion } from 'framer-motion';
import { 
  Building2, 
  MapPin, 
  Users, 
  Store, 
  Truck, 
  ShoppingBag,
  TrendingUp,
  Calendar
} from 'lucide-react';
import { BusinessOverview } from '@/hooks/useDashboard';

interface BusinessOverviewCardProps {
  data: BusinessOverview | null | undefined;
}

const stageLabels = {
  idea: { label: 'Idea Stage', color: 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200' },
  planning: { label: 'Planning', color: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200' },
  registration: { label: 'Registration', color: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200' },
  operational: { label: 'Operational', color: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200' },
  scaling: { label: 'Scaling', color: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200' },
};

export function BusinessOverviewCard({ data }: BusinessOverviewCardProps) {
  // Handle null/undefined data
  if (!data) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 border border-gray-100 dark:border-gray-700"
      >
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center">
            <Building2 className="w-6 h-6 text-white" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              Business Overview
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">No data available</p>
          </div>
        </div>
      </motion.div>
    );
  }

  const stageInfo = stageLabels[data.currentStage] || stageLabels.idea;
  const keyMetrics = data.keyMetrics || {};
  const location = data.location || {};
  const businessCharacteristics = data.businessCharacteristics || {};

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 border border-gray-100 dark:border-gray-700"
    >
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center">
            <Building2 className="w-6 h-6 text-white" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              {data.businessName || 'Your Business'}
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">{data.businessType}</p>
          </div>
        </div>
        <span className={`px-3 py-1 rounded-full text-xs font-medium ${stageInfo.color}`}>
          {stageInfo.label}
        </span>
      </div>

      {/* Location */}
      {(location.city || location.state) && (
        <div className="flex items-center gap-2 text-gray-600 dark:text-gray-300 mb-4">
          <MapPin className="w-4 h-4" />
          <span className="text-sm">
            {[location.city, location.state].filter(Boolean).join(', ')}
          </span>
        </div>
      )}

      {/* Key Metrics */}
      <div className="grid grid-cols-2 gap-4 mb-4">
        {keyMetrics.estimatedTurnover && (
          <div className="bg-gray-50 dark:bg-gray-700/50 rounded-lg p-3">
            <div className="flex items-center gap-2 text-gray-500 dark:text-gray-400 mb-1">
              <TrendingUp className="w-4 h-4" />
              <span className="text-xs">Est. Turnover</span>
            </div>
            <p className="text-lg font-semibold text-gray-900 dark:text-white">
              ₹{(keyMetrics.estimatedTurnover / 100000).toFixed(1)}L
            </p>
          </div>
        )}

        {keyMetrics.employeeCount !== undefined && (
          <div className="bg-gray-50 dark:bg-gray-700/50 rounded-lg p-3">
            <div className="flex items-center gap-2 text-gray-500 dark:text-gray-400 mb-1">
              <Users className="w-4 h-4" />
              <span className="text-xs">Employees</span>
            </div>
            <p className="text-lg font-semibold text-gray-900 dark:text-white">
              {keyMetrics.employeeCount}
            </p>
          </div>
        )}
      </div>

      {/* Business Characteristics */}
      <div className="flex flex-wrap gap-2 mb-4">
        {businessCharacteristics.sellsFood && (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-orange-100 dark:bg-orange-900/50 text-orange-700 dark:text-orange-300 rounded-md text-xs">
            <ShoppingBag className="w-3 h-3" />
            Food Business
          </span>
        )}
        {businessCharacteristics.onlineDelivery && (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 rounded-md text-xs">
            <Truck className="w-3 h-3" />
            Online Delivery
          </span>
        )}
        {businessCharacteristics.hasPhysicalStore && (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 dark:bg-green-900/50 text-green-700 dark:text-green-300 rounded-md text-xs">
            <Store className="w-3 h-3" />
            Physical Store
          </span>
        )}
      </div>

      {/* Target Platforms */}
      {keyMetrics.targetPlatforms && keyMetrics.targetPlatforms.length > 0 && (
        <div className="border-t border-gray-100 dark:border-gray-700 pt-4">
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">Target Platforms</p>
          <div className="flex flex-wrap gap-2">
            {keyMetrics.targetPlatforms.map((platform, idx) => (
              <span
                key={idx}
                className="px-2 py-1 bg-indigo-50 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 rounded text-xs"
              >
                {platform}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Last Updated */}
      {data.extractedAt && (
        <div className="flex items-center gap-2 text-xs text-gray-400 mt-4 pt-4 border-t border-gray-100 dark:border-gray-700">
          <Calendar className="w-3 h-3" />
          <span>Updated {new Date(data.extractedAt).toLocaleDateString()}</span>
        </div>
      )}
    </motion.div>
  );
}

export default BusinessOverviewCard;
