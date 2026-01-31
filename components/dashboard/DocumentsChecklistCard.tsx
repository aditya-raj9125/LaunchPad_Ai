'use client';

import { motion } from 'framer-motion';
import { 
  FileText,
  CheckCircle2,
  Upload,
  AlertCircle,
  XCircle,
  ChevronRight,
  FileCheck
} from 'lucide-react';
import { DocumentsChecklist, DocumentCategory, DocumentStatus } from '@/hooks/useDashboard';

interface DocumentsChecklistCardProps {
  data: DocumentsChecklist | null | undefined;
}

const statusIcons = {
  not_uploaded: { icon: Upload, color: 'text-gray-400' },
  uploaded: { icon: FileText, color: 'text-blue-500' },
  verified: { icon: CheckCircle2, color: 'text-green-500' },
  rejected: { icon: XCircle, color: 'text-red-500' },
};

const statusLabels = {
  not_uploaded: 'Required',
  uploaded: 'Pending Review',
  verified: 'Verified',
  rejected: 'Rejected',
};

export function DocumentsChecklistCard({ data }: DocumentsChecklistCardProps) {
  if (!data) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 border border-gray-100 dark:border-gray-700"
      >
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 bg-gray-200 dark:bg-gray-700 rounded-lg flex items-center justify-center">
            <FileCheck className="w-5 h-5 text-gray-400" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Documents Checklist</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">No data available</p>
          </div>
        </div>
        <div className="flex items-center justify-center h-48">
          <p className="text-gray-500">Sync dashboard to see your documents.</p>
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
          <div className="w-10 h-10 bg-gradient-to-br from-amber-500 to-orange-600 rounded-lg flex items-center justify-center">
            <FileCheck className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              Documents Checklist
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {data.totalUploaded} of {data.totalRequired} documents
            </p>
          </div>
        </div>

        {/* Completion Badge */}
        <div className="flex items-center gap-2">
          <div className={`px-3 py-1 rounded-full text-sm font-medium ${
            data.completionPercentage >= 80
              ? 'bg-green-100 text-green-700 dark:bg-green-900/50 dark:text-green-300'
              : data.completionPercentage >= 50
              ? 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/50 dark:text-yellow-300'
              : 'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300'
          }`}>
            {data.completionPercentage}% Complete
          </div>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="bg-gray-50 dark:bg-gray-700/50 rounded-lg p-3 text-center">
          <div className="text-2xl font-bold text-gray-900 dark:text-white">
            {data.totalRequired}
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">Required</p>
        </div>
        <div className="bg-blue-50 dark:bg-blue-900/30 rounded-lg p-3 text-center">
          <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
            {data.totalUploaded}
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">Uploaded</p>
        </div>
        <div className="bg-green-50 dark:bg-green-900/30 rounded-lg p-3 text-center">
          <div className="text-2xl font-bold text-green-600 dark:text-green-400">
            {data.totalVerified}
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">Verified</p>
        </div>
      </div>

      {/* Document Categories */}
      <div className="space-y-4">
        {data.categories?.map((category, idx) => (
          <DocumentCategorySection key={idx} category={category} />
        ))}
      </div>
    </motion.div>
  );
}

function DocumentCategorySection({ category }: { category: DocumentCategory }) {
  return (
    <div className="border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
      {/* Category Header */}
      <div className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-800/50">
        <div className="flex items-center gap-2">
          <FileText className="w-5 h-5 text-gray-500" />
          <span className="font-medium text-gray-900 dark:text-white">
            {category.name}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-20 bg-gray-200 dark:bg-gray-700 rounded-full h-2">
            <div
              className={`h-2 rounded-full ${
                category.completionPercentage >= 80
                  ? 'bg-green-500'
                  : category.completionPercentage >= 50
                  ? 'bg-yellow-500'
                  : 'bg-red-500'
              }`}
              style={{ width: `${category.completionPercentage}%` }}
            />
          </div>
          <span className="text-xs text-gray-500 dark:text-gray-400 w-10 text-right">
            {category.completionPercentage}%
          </span>
        </div>
      </div>

      {/* Documents List */}
      <div className="divide-y divide-gray-100 dark:divide-gray-700">
        {category.documents.map((doc) => (
          <DocumentRow key={doc.id} document={doc} />
        ))}
      </div>
    </div>
  );
}

function DocumentRow({ document }: { document: DocumentStatus }) {
  const StatusIcon = statusIcons[document.status].icon;
  
  return (
    <div className="flex items-center justify-between p-4 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
      <div className="flex items-center gap-3">
        <StatusIcon className={`w-5 h-5 ${statusIcons[document.status].color}`} />
        <div>
          <p className={`text-sm font-medium ${
            document.status === 'verified'
              ? 'text-gray-700 dark:text-gray-300'
              : document.status === 'rejected'
              ? 'text-red-600 dark:text-red-400'
              : 'text-gray-900 dark:text-white'
          }`}>
            {document.name}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {document.requiredFor.slice(0, 2).join(', ')}
            {document.requiredFor.length > 2 && ` +${document.requiredFor.length - 2} more`}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {document.isRequired && document.status === 'not_uploaded' && (
          <span className="text-xs px-2 py-1 bg-red-100 text-red-600 dark:bg-red-900/50 dark:text-red-400 rounded">
            Required
          </span>
        )}
        <span className={`text-xs px-2 py-1 rounded ${
          document.status === 'verified'
            ? 'bg-green-100 text-green-600 dark:bg-green-900/50 dark:text-green-400'
            : document.status === 'rejected'
            ? 'bg-red-100 text-red-600 dark:bg-red-900/50 dark:text-red-400'
            : document.status === 'uploaded'
            ? 'bg-blue-100 text-blue-600 dark:bg-blue-900/50 dark:text-blue-400'
            : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
        }`}>
          {statusLabels[document.status]}
        </span>
        <ChevronRight className="w-4 h-4 text-gray-400" />
      </div>
    </div>
  );
}

export default DocumentsChecklistCard;
