'use client';

import { motion } from 'framer-motion';
import { CircularProgressbar, buildStyles } from 'react-circular-progressbar';
import 'react-circular-progressbar/dist/styles.css';
import { 
  TrendingUp, 
  TrendingDown, 
  Minus,
  CheckCircle2,
  AlertCircle,
  Lightbulb,
  Award
} from 'lucide-react';
import { ComplianceScore } from '@/hooks/useDashboard';

interface ComplianceScoreCardProps {
  data: ComplianceScore | null | undefined;
}

const gradeColors = {
  A: { bg: 'bg-emerald-500', text: 'text-emerald-500', path: '#10b981' },
  B: { bg: 'bg-green-500', text: 'text-green-500', path: '#22c55e' },
  C: { bg: 'bg-yellow-500', text: 'text-yellow-500', path: '#eab308' },
  D: { bg: 'bg-orange-500', text: 'text-orange-500', path: '#f97316' },
  F: { bg: 'bg-red-500', text: 'text-red-500', path: '#ef4444' },
};

const trendIcons = {
  improving: { icon: TrendingUp, color: 'text-green-500', label: 'Improving' },
  stable: { icon: Minus, color: 'text-gray-500', label: 'Stable' },
  declining: { icon: TrendingDown, color: 'text-red-500', label: 'Declining' },
};

export function ComplianceScoreCard({ data }: ComplianceScoreCardProps) {
  if (!data) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 border border-gray-100 dark:border-gray-700"
      >
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 bg-gray-200 dark:bg-gray-700 rounded-lg flex items-center justify-center">
            <Award className="w-5 h-5 text-gray-400" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              Compliance Score
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">No data available</p>
          </div>
        </div>
        <div className="flex items-center justify-center h-48">
          <p className="text-gray-500">Sync dashboard to see your score.</p>
        </div>
      </motion.div>
    );
  }

  const gradeColor = gradeColors[data.grade] || gradeColors.C;
  const TrendIcon = trendIcons[data.trend]?.icon || Minus;
  const trendLabel = trendIcons[data.trend]?.label || 'Stable';
  const trendColor = trendIcons[data.trend]?.color || 'text-gray-500';
  const percentage = Math.round((data.score / data.maxScore) * 100);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 border border-gray-100 dark:border-gray-700"
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 ${gradeColor.bg} rounded-lg flex items-center justify-center`}>
            <Award className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              Compliance Score
            </h3>
            <div className="flex items-center gap-2">
              <TrendIcon className={`w-4 h-4 ${trendColor}`} />
              <span className={`text-sm ${trendColor}`}>
                {trendLabel}
              </span>
            </div>
          </div>
        </div>

        {/* Grade Badge */}
        <div className={`w-12 h-12 ${gradeColor.bg} rounded-full flex items-center justify-center`}>
          <span className="text-2xl font-bold text-white">{data.grade}</span>
        </div>
      </div>

      {/* Score Display */}
      <div className="flex items-center justify-center mb-6">
        <div className="w-36 h-36">
          <CircularProgressbar
            value={percentage}
            text={`${data.score}`}
            styles={buildStyles({
              textSize: '24px',
              textColor: gradeColor.path,
              pathColor: gradeColor.path,
              trailColor: '#e5e7eb',
              pathTransitionDuration: 0.5,
            })}
          />
        </div>
      </div>

      {/* Score Details */}
      <div className="text-center mb-6">
        <p className="text-sm text-gray-500 dark:text-gray-400">
          out of {data.maxScore} points
        </p>
        {data.previousScore !== undefined && (
          <p className="text-sm mt-1">
            {data.score > data.previousScore ? (
              <span className="text-green-500">
                +{data.score - data.previousScore} since last sync
              </span>
            ) : data.score < data.previousScore ? (
              <span className="text-red-500">
                {data.score - data.previousScore} since last sync
              </span>
            ) : (
              <span className="text-gray-500">No change since last sync</span>
            )}
          </p>
        )}
      </div>

      {/* Score Factors */}
      <div className="space-y-3 mb-6">
        <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
          Score Breakdown
        </p>
        {data.factors?.map((factor, idx) => (
          <div key={idx} className="space-y-1">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-700 dark:text-gray-300">{factor.name}</span>
              <span className="text-sm font-medium text-gray-900 dark:text-white">
                {factor.score}/{factor.maxScore}
              </span>
            </div>
            <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${(factor.score / factor.maxScore) * 100}%` }}
                transition={{ duration: 0.5, delay: idx * 0.1 }}
                className={`h-2 rounded-full ${
                  factor.score / factor.maxScore >= 0.8
                    ? 'bg-green-500'
                    : factor.score / factor.maxScore >= 0.5
                    ? 'bg-yellow-500'
                    : 'bg-red-500'
                }`}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Recommendations */}
      {data.recommendations && data.recommendations.length > 0 && (
        <div className="border-t border-gray-100 dark:border-gray-700 pt-4">
          <div className="flex items-center gap-2 mb-3">
            <Lightbulb className="w-4 h-4 text-yellow-500" />
            <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
              Recommendations
            </p>
          </div>
          <ul className="space-y-2">
            {data.recommendations.slice(0, 3).map((rec, idx) => (
              <li key={idx} className="flex items-start gap-2 text-sm text-gray-600 dark:text-gray-400">
                <AlertCircle className="w-4 h-4 text-blue-500 mt-0.5 flex-shrink-0" />
                <span>{rec}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </motion.div>
  );
}

export default ComplianceScoreCard;
