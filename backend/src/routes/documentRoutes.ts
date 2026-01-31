import { Router, Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import multer from 'multer';
import { documentRepo, businessProfileRepo } from '../database/repositories';
import { documentAgent } from '../agents';
import documentSubAgent from '../agents/documentSubAgent';
import documentService from '../services/documentService';
import agentOrchestrator from '../orchestrator/agentOrchestrator';
import { asyncHandler, authMiddleware } from '../middleware';
import logger from '../utils/logger';

const router = Router();

// Ensure upload directory exists
const uploadDir = process.env.UPLOAD_DIR || './uploads';
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Configure multer for file uploads
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
    files: 1
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      'application/pdf',
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/gif',
      'image/webp'
    ];
    
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Allowed: PDF, JPG, JPEG, PNG'));
    }
  }
});

/**
 * POST /api/documents/upload
 * Upload a document and analyze it (authenticated users)
 */
router.post(
  '/upload',
  authMiddleware,
  upload.single('document'),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = (req as any).userId;
    const file = req.file;

    if (!file) {
      return res.status(400).json({
        success: false,
        error: 'No document file provided'
      });
    }

    // Validate file size
    const maxSize = parseInt(process.env.MAX_FILE_SIZE || '10485760');
    if (file.size > maxSize) {
      return res.status(400).json({
        success: false,
        error: `File size exceeds maximum of ${maxSize / 1024 / 1024}MB`
      });
    }

    // Validate file type
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
    if (!allowedTypes.includes(file.mimetype)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid file type. Allowed: PDF, JPEG, PNG'
      });
    }

    // Get business profile
    const profile = await businessProfileRepo.getProfileByUserId(userId);
    if (!profile) {
      return res.status(400).json({
        success: false,
        error: 'Business profile not found. Please create a profile first.'
      });
    }

    // Generate unique filename
    const timestamp = Date.now();
    const fileName = `${userId}_${timestamp}_${file.originalname}`;
    const filePath = path.join(uploadDir, fileName);

    // Save file from buffer
    fs.writeFileSync(filePath, file.buffer);

    logger.info('Document uploaded', {
      userId,
      fileName: file.originalname,
      size: file.size,
      type: file.mimetype
    });

    // Analyze document with Document Agent
    const context = {
      user_id: userId,
      session_id: req.body.session_id || '',
      business_profile: profile,
      message_history: []
    };

    const analysis = await documentAgent.process(
      'I have uploaded a document',
      context,
      { name: file.originalname, size: file.size, mimetype: file.mimetype }
    );

    // Save document to database
    const document = await documentRepo.createDocument({
      user_id: userId,
      business_profile_id: profile.id,
      document_type: analysis.metadata?.document_type || 'Unknown',
      file_name: file.originalname,
      file_path: filePath,
      file_size: file.size,
      mime_type: file.mimetype,
      extracted_metadata: analysis.metadata,
      compliance_relevance: analysis.metadata?.compliance_relevance || []
    });

    res.status(201).json({
      success: true,
      data: {
        document_id: document.id,
        file_name: file.originalname,
        document_type: analysis.metadata?.document_type,
        compliance_relevance: analysis.metadata?.compliance_relevance,
        analysis: analysis.message
      }
    });
  })
);

/**
 * GET /api/documents
 * Get all documents for user
 */
router.get(
  '/',
  authMiddleware,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = (req as any).userId;

    const documents = await documentRepo.getDocumentsByUserId(userId);

    res.json({
      success: true,
      data: {
        documents: documents.map(doc => ({
          id: doc.id,
          document_type: doc.document_type,
          file_name: doc.file_name,
          file_size: doc.file_size,
          compliance_relevance: doc.compliance_relevance,
          uploaded_at: doc.uploaded_at
        })),
        count: documents.length
      }
    });
  })
);

/**
 * GET /api/documents/:id
 * Get specific document details
 */
router.get(
  '/:id',
  authMiddleware,
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;

    const document = await documentRepo.getDocumentById(id);

    if (!document) {
      return res.status(404).json({
        success: false,
        error: 'Document not found'
      });
    }

    res.json({
      success: true,
      data: document
    });
  })
);

/**
 * GET /api/documents/requirements
 * Get document requirements based on profile
 */
router.get(
  '/requirements/check',
  authMiddleware,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = (req as any).userId;

    // Get uploaded documents
    const uploadedDocs = await documentRepo.getDocumentsByUserId(userId);
    const uploadedTypes = uploadedDocs.map(d => d.document_type);

    // Get required documents from profile context
    const profile = await businessProfileRepo.getProfileByUserId(userId);
    
    if (!profile) {
      return res.json({
        success: true,
        data: {
          message: 'Create a business profile first to see document requirements'
        }
      });
    }

    // Common required documents
    const commonDocs = [
      { type: 'PAN Card', required: true, description: 'Required for most registrations' },
      { type: 'Aadhaar Card', required: true, description: 'Identity verification' },
      { type: 'Address Proof', required: true, description: 'Business or personal address' },
      { type: 'Bank Statement', required: true, description: 'Required for GST, platform onboarding' }
    ];

    // Mark what's uploaded
    const requirements = commonDocs.map(doc => ({
      ...doc,
      uploaded: uploadedTypes.includes(doc.type),
      status: uploadedTypes.includes(doc.type) ? '✅ Uploaded' : '❌ Missing'
    }));

    res.json({
      success: true,
      data: {
        requirements,
        summary: {
          total: requirements.length,
          uploaded: requirements.filter(r => r.uploaded).length,
          missing: requirements.filter(r => !r.uploaded).length
        }
      }
    });
  })
);

// ============================================
// NEW DOCUMENT INTELLIGENCE SYSTEM ROUTES
// ============================================

/**
 * POST /api/documents/upload-simple
 * Upload and process a document (no auth required for guests)
 */
router.post(
  '/upload-simple',
  upload.single('document'),
  asyncHandler(async (req: Request, res: Response) => {
    const file = req.file;
    const userId = req.body.userId || req.headers['x-user-id'] as string || 'guest';
    const sessionId = req.body.sessionId || req.headers['x-session-id'] as string || 'default';

    if (!file) {
      return res.status(400).json({
        success: false,
        error: 'No file uploaded. Please attach a document.'
      });
    }

    logger.info('Document upload request (simple)', {
      fileName: file.originalname,
      size: file.size,
      userId
    });

    // Parse business profile if provided
    let businessProfile;
    if (req.body.businessProfile) {
      try {
        businessProfile = JSON.parse(req.body.businessProfile);
      } catch (e) {
        // Ignore parse errors
      }
    }

    const result = await documentService.processFromBuffer(
      file.buffer,
      file.originalname,
      file.mimetype,
      userId,
      sessionId,
      businessProfile
    );

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: result.error
      });
    }

    res.json({
      success: true,
      data: {
        documentId: result.document?.id,
        documentType: result.document?.documentType,
        classification: result.document?.classification,
        complianceMapping: result.document?.complianceMapping,
        explanation: result.agentResponse?.explanation,
        suggestions: result.agentResponse?.suggestions,
        disclaimer: result.agentResponse?.disclaimer
      }
    });
  })
);

/**
 * POST /api/documents/query
 * Ask a question about documents
 */
router.post(
  '/query',
  asyncHandler(async (req: Request, res: Response) => {
    const { query, userId, sessionId, businessProfile, messageHistory, requiredCompliances } = req.body;

    if (!query) {
      return res.status(400).json({
        success: false,
        error: 'Query is required'
      });
    }

    const effectiveUserId = userId || req.headers['x-user-id'] as string || 'guest';
    const effectiveSessionId = sessionId || req.headers['x-session-id'] as string || 'default';

    logger.info('Document query request', { query, userId: effectiveUserId });

    const response = await documentService.handleQuery(
      query,
      effectiveUserId,
      effectiveSessionId,
      businessProfile,
      messageHistory,
      requiredCompliances
    );

    res.json({
      success: response.success,
      data: {
        answer: response.explanation,
        documentType: response.documentType,
        missingDocuments: response.missingDocuments,
        suggestions: response.suggestions,
        disclaimer: response.disclaimer
      },
      error: response.error
    });
  })
);

/**
 * POST /api/documents/check-compliance
 * Check if a document can be used for a specific compliance
 */
router.post(
  '/check-compliance',
  asyncHandler(async (req: Request, res: Response) => {
    const { documentId, complianceName, businessProfile } = req.body;

    if (!documentId || !complianceName) {
      return res.status(400).json({
        success: false,
        error: 'documentId and complianceName are required'
      });
    }

    const response = await documentService.checkDocumentForCompliance(
      documentId,
      complianceName,
      businessProfile
    );

    res.json({
      success: response.success,
      data: {
        canUse: response.success,
        explanation: response.explanation,
        disclaimer: response.disclaimer
      },
      error: response.error
    });
  })
);

/**
 * POST /api/documents/missing
 * Get missing documents for required compliances
 */
router.post(
  '/missing',
  asyncHandler(async (req: Request, res: Response) => {
    const { userId, requiredCompliances, businessProfile } = req.body;

    if (!requiredCompliances || !Array.isArray(requiredCompliances)) {
      return res.status(400).json({
        success: false,
        error: 'requiredCompliances array is required'
      });
    }

    const effectiveUserId = userId || req.headers['x-user-id'] as string || 'guest';

    const response = await documentService.getMissingDocuments(
      effectiveUserId,
      requiredCompliances,
      businessProfile
    );

    res.json({
      success: response.success,
      data: {
        explanation: response.explanation,
        missingDocuments: response.missingDocuments,
        disclaimer: response.disclaimer
      }
    });
  })
);

/**
 * GET /api/documents/user/:userId/summary
 * Get document summary for a user
 */
router.get(
  '/user/:userId/summary',
  asyncHandler(async (req: Request, res: Response) => {
    const { userId } = req.params;

    const documents = documentService.getUserDocuments(userId);

    res.json({
      success: true,
      data: {
        documents: documents.map(doc => ({
          id: doc.id,
          fileName: doc.originalFileName,
          documentType: doc.documentType,
          classification: doc.classification,
          uploadedAt: doc.uploadedAt,
          status: doc.status
        })),
        summary: documentService.getDocumentSummary(userId)
      }
    });
  })
);

/**
 * GET /api/documents/types/allowed
 * Get allowed file types and limits
 */
router.get(
  '/types/allowed',
  asyncHandler(async (req: Request, res: Response) => {
    res.json({
      success: true,
      data: {
        allowedTypes: documentService.getAllowedFileTypes(),
        maxFileSize: documentService.getMaxFileSize(),
        maxFileSizeMB: documentService.getMaxFileSize() / 1024 / 1024
      }
    });
  })
);

/**
 * DELETE /api/documents/simple/:documentId
 * Delete a document (simple endpoint)
 */
router.delete(
  '/simple/:documentId',
  asyncHandler(async (req: Request, res: Response) => {
    const { documentId } = req.params;
    const userId = req.headers['x-user-id'] as string || req.body.userId;

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'userId is required'
      });
    }

    const deleted = documentService.deleteDocument(documentId, userId);

    if (!deleted) {
      return res.status(404).json({
        success: false,
        error: 'Document not found or unauthorized'
      });
    }

    res.json({
      success: true,
      message: 'Document deleted successfully'
    });
  })
);

// Multer error handler
router.use((err: any, req: Request, res: Response, next: any) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        error: 'File size exceeds limit (max 10MB)'
      });
    }
    return res.status(400).json({
      success: false,
      error: err.message
    });
  }
  
  if (err.message && err.message.includes('Invalid file type')) {
    return res.status(400).json({
      success: false,
      error: err.message
    });
  }
  
  next(err);
});

export default router;
