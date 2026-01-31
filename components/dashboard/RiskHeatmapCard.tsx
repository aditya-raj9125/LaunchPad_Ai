'use client';

import { motion } from 'framer-motion';
import { 
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  TrendingDown
} from 'lucide-react';
import { RiskHeatmap, RiskCategory, Risk } from '@/hooks/useDashboard';

interface RiskHeatmapCardProps {
  data: RiskHeatmap | null | undefined;
}

const riskLevelColors = {
  low: {
    bg: 'bg-green-500',
    bgLight: 'bg-green-100 dark:bg-green-900/30',
    text: 'text-green-600 dark:text-green-400',
    border: 'border-green-200 dark:border-green-800',
  },
  medium: {
    bg: 'bg-yellow-500',
    bgLight: 'bg-yellow-100 dark:bg-yellow-900/30',
    text: 'text-yellow-600 dark:text-yellow-400',
    border: 'border-yellow-200 dark:border-yellow-800',
  },
  high: {
    bg: 'bg-orange-500',
    bgLight: 'bg-orange-100 dark:bg-orange-900/30',
    text: 'text-orange-600 dark:text-orange-400',
    border: 'border-orange-200 dark:border-orange-800',
  },
  critical: {
    bg: 'bg-red-500',
    bgLight: 'bg-red-100 dark:bg-red-900/30',
    text: 'text-red-600 dark:text-red-400',
    border: 'border-red-200 dark:border-red-800',
  },
};

const statusIcons = {
  identified: AlertTriangle,
  mitigating: TrendingDown,
  mitigated: CheckCircle2,
  accepted: XCircle,
};

export function RiskHeatmapCard({ data }: RiskHeatmapCardProps) {
  if (!data) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 border border-gray-100 dark:border-gray-700"
      >
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 bg-gray-200 dark:bg-gray-700 rounded-lg flex items-center justify-center">
            <ShieldAlert className="w-5 h-5 text-gray-400" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              Risk Heatmap
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">No data available</p>
          </div>
        </div>
        <div className="flex items-center justify-center h-48">
          <p className="text-gray-500">Sync dashboard to see your risk analysis.</p>
        </div>
      </motion.div>
    );
  }

  const overallColor = riskLevelColors[data.overallRiskLevel] || riskLevelColors.medium;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 border border-gray-100 dark:border-gray-700"
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 ${overallColor.bg} rounded-lg flex items-center justify-center`}>
            <ShieldAlert className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              Risk Heatmap
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Overall Risk Level: <span className={`font-medium ${overallColor.text} capitalize`}>{data.overallRiskLevel}</span>
            </p>
          </div>
        </div>

        {/* Mitigation Progress */}
        <div className="text-right">
          <div className="text-2xl font-bold text-gray-900 dark:text-white">
            {data.mitigationProgress}%
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">Mitigated</p>
        </div>
      </div>

      {/* Risk Categories Grid */}
      <div className="grid grid-cols-2 gap-3 mb-6">
        {data.categories?.map((category, idx) => {
          const colors = riskLevelColors[category.level] || riskLevelColors.medium;
          return (
            <motion.div
              key={idx}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: idx * 0.1 }}
              className={`p-4 rounded-lg border ${colors.border} ${colors.bgLight}`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-900 dark:text-white">
                  {category.name}
                </span>
                <span className={`w-3 h-3 rounded-full ${colors.bg}`} />
              </div>
              <div className="flex items-baseline gap-1">
                <span className={`text-2xl font-bold ${colors.text}`}>
                  {category.riskCount}
                </span>
                <span className="text-xs text-gray-500 dark:text-gray-400">risks</span>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 line-clamp-2">
                {category.description}
              </p>
            </motion.div>
          );
        })}
      </div>

      {/* Top Risks */}
      {data.topRisks && data.topRisks.length > 0 && (
        <div>
          <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
            Top Risks
          </h4>
          <div className="space-y-3">
            {data.topRisks.slice(0, 4).map((risk, idx) => {
              const colors = riskLevelColors[risk.level] || riskLevelColors.medium;
              const StatusIcon = statusIcons[risk.status] || AlertTriangle;
              
              return (
                <motion.div
                  key={risk.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.1 }}
                  className={`p-4 rounded-lg border ${colors.border} ${colors.bgLight}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-xs px-2 py-0.5 rounded ${colors.bg} text-white capitalize`}>
                          {risk.level}
                        </span>
                        <span className="text-xs text-gray-500 dark:text-gray-400">
                          {risk.category}
                        </span>
                      </div>
                      <p className="text-sm text-gray-800 dark:text-gray-200">
                        {risk.description}
                      </p>
                      
                      {/* Likelihood & Impact */}
                      <div className="flex items-center gap-4 mt-2">
                        <div className="flex items-center gap-1">
                          <span className="text-xs text-gray-500 dark:text-gray-400">Likelihood:</span>
                          <div className="flex gap-0.5">
                            {[1, 2, 3, 4, 5].map((i) => (
                              <div
                                key={i}
                                className={`w-2 h-2 rounded-full ${
                                  i <= risk.likelihood ? colors.bg : 'bg-gray-200 dark:bg-gray-700'
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="text-xs text-gray-500 dark:text-gray-400">Impact:</span>
                          <div className="flex gap-0.5">
                            {[1, 2, 3, 4, 5].map((i) => (
                              <div
                                key={i}
                                className={`w-2 h-2 rounded-full ${
                                  i <= risk.impact ? colors.bg : 'bg-gray-200 dark:bg-gray-700'
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Mitigation */}
                      {risk.mitigation && (
                        <p className="text-xs text-gray-600 dark:text-gray-400 mt-2">
                          💡 {risk.mitigation}
                        </p>
                      )}
                    </div>

                    {/* Status Icon */}
                    <div className="flex items-center gap-1">
                      <StatusIcon className={`w-5 h-5 ${
                        risk.status === 'mitigated' ? 'text-green-500' :
                        risk.status === 'mitigating' ? 'text-blue-500' :
                        risk.status === 'accepted' ? 'text-gray-500' :
                        colors.text
                      }`} />
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}

      {/* Risk Legend */}
      <div className="flex items-center justify-center gap-6 mt-6 pt-4 border-t border-gray-100 dark:border-gray-700">
        {(['low', 'medium', 'high', 'critical'] as const).map((level) => (
          <div key={level} className="flex items-center gap-1.5">
            <div className={`w-3 h-3 rounded-full ${riskLevelColors[level].bg}`} />
            <span className="text-xs text-gray-500 dark:text-gray-400 capitalize">{level}</span>
          </div>
        ))}
      </div>
    </motion.div>
  );
}

export default RiskHeatmapCard;
