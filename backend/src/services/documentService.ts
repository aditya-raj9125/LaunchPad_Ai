import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import logger from '../utils/logger';
import documentSubAgent from '../agents/documentSubAgent';
import {
  UploadedDocument,
  DocumentType,
  DocumentAgentResponse,
  DocumentQueryContext,
  BusinessProfile,
  Message,
  ComplianceResult
} from '../types';

/**
 * Document Service
 * Handles file storage, document processing, and document management
 */
class DocumentService {
  private readonly uploadDir: string;
  private readonly maxFileSize: number = 10 * 1024 * 1024; // 10MB
  private readonly allowedMimeTypes: string[] = [
    'application/pdf',
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/gif',
    'image/webp'
  ];

  // In-memory document store (replace with database in production)
  private documents: Map<string, UploadedDocument> = new Map();
  private userDocuments: Map<string, string[]> = new Map(); // userId -> documentIds

  constructor() {
    this.uploadDir = process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads');
    this.ensureUploadDir();
  }

  /**
   * Ensure upload directory exists
   */
  private ensureUploadDir(): void {
    if (!fs.existsSync(this.uploadDir)) {
      fs.mkdirSync(this.uploadDir, { recursive: true });
      logger.info('Created upload directory', { path: this.uploadDir });
    }
  }

  /**
   * Validate uploaded file
   */
  validateFile(file: {
    originalname: string;
    mimetype: string;
    size: number;
  }): { valid: boolean; error?: string } {
    // Check file size
    if (file.size > this.maxFileSize) {
      return {
        valid: false,
        error: `File size exceeds maximum limit of ${this.maxFileSize / 1024 / 1024}MB`
      };
    }

    // Check mime type
    if (!this.allowedMimeTypes.includes(file.mimetype)) {
      return {
        valid: false,
        error: `File type not supported. Allowed types: PDF, JPG, JPEG, PNG`
      };
    }

    return { valid: true };
  }

  /**
   * Save uploaded file and process it
   */
  async processUpload(
    file: {
      originalname: string;
      mimetype: string;
      size: number;
      buffer?: Buffer;
      path?: string;
    },
    userId: string,
    sessionId: string,
    businessProfile?: BusinessProfile
  ): Promise<{
    success: boolean;
    document?: UploadedDocument;
    agentResponse?: DocumentAgentResponse;
    error?: string;
  }> {
    logger.info('Processing document upload', {
      fileName: file.originalname,
      userId,
      sessionId
    });

    // Validate file
    const validation = this.validateFile(file);
    if (!validation.valid) {
      return { success: false, error: validation.error };
    }

    try {
      // Generate unique ID and file path
      const documentId = uuidv4();
      const fileExtension = path.extname(file.originalname);
      const storedFileName = `${documentId}${fileExtension}`;
      const filePath = path.join(this.uploadDir, storedFileName);

      // Save file
      if (file.buffer) {
        fs.writeFileSync(filePath, file.buffer);
      } else if (file.path) {
        fs.copyFileSync(file.path, filePath);
      } else {
        return { success: false, error: 'No file data provided' };
      }

      logger.info('File saved', { documentId, filePath });

      // Process document with Document Sub-Agent
      const agentResponse = await documentSubAgent.processDocument(
        filePath,
        file.mimetype,
        file.originalname,
        { userId, sessionId, businessProfile }
      );

      if (!agentResponse.success) {
        // Clean up file on failure
        this.deleteFile(filePath);
        return {
          success: false,
          error: agentResponse.error || 'Document processing failed'
        };
      }

      // Create document record
      const document: UploadedDocument = {
        id: documentId,
        userId,
        sessionId,
        originalFileName: file.originalname,
        originalFileUrl: filePath,
        mimeType: file.mimetype,
        fileSize: file.size,
        extractedText: '', // Populated by agent
        documentType: agentResponse.documentType || DocumentType.UNKNOWN,
        classification: agentResponse.classification!,
        complianceMapping: agentResponse.complianceMapping,
        uploadedAt: new Date(),
        processedAt: new Date(),
        status: 'completed'
      };

      // Store document
      this.documents.set(documentId, document);
      
      // Add to user's documents
      const userDocs = this.userDocuments.get(userId) || [];
      userDocs.push(documentId);
      this.userDocuments.set(userId, userDocs);

      logger.info('Document processed and stored', {
        documentId,
        documentType: document.documentType
      });

      return {
        success: true,
        document,
        agentResponse
      };

    } catch (error: any) {
      logger.error('Document upload processing failed', { error: error.message });
      return {
        success: false,
        error: `Upload failed: ${error.message}`
      };
    }
  }

  /**
   * Process document from buffer directly
   */
  async processFromBuffer(
    buffer: Buffer,
    fileName: string,
    mimeType: string,
    userId: string,
    sessionId: string,
    businessProfile?: BusinessProfile
  ): Promise<{
    success: boolean;
    document?: UploadedDocument;
    agentResponse?: DocumentAgentResponse;
    error?: string;
  }> {
    return this.processUpload(
      {
        originalname: fileName,
        mimetype: mimeType,
        size: buffer.length,
        buffer
      },
      userId,
      sessionId,
      businessProfile
    );
  }

  /**
   * Get document by ID
   */
  getDocument(documentId: string): UploadedDocument | undefined {
    return this.documents.get(documentId);
  }

  /**
   * Get all documents for a user
   */
  getUserDocuments(userId: string): UploadedDocument[] {
    const docIds = this.userDocuments.get(userId) || [];
    return docIds
      .map(id => this.documents.get(id))
      .filter((doc): doc is UploadedDocument => doc !== undefined);
  }

  /**
   * Get documents for a session
   */
  getSessionDocuments(sessionId: string): UploadedDocument[] {
    return Array.from(this.documents.values())
      .filter(doc => doc.sessionId === sessionId);
  }

  /**
   * Handle document query
   */
  async handleQuery(
    query: string,
    userId: string,
    sessionId: string,
    businessProfile?: BusinessProfile,
    messageHistory?: Message[],
    requiredCompliances?: ComplianceResult[]
  ): Promise<DocumentAgentResponse> {
    logger.info('Handling document query', { query, userId });

    const context: DocumentQueryContext = {
      userId,
      sessionId,
      businessProfile,
      uploadedDocuments: this.getUserDocuments(userId),
      chatHistory: messageHistory || [],
      requiredCompliances,
      currentQuery: query
    };

    return await documentSubAgent.handleDocumentQuery(query, context);
  }

  /**
   * Check document for specific compliance
   */
  async checkDocumentForCompliance(
    documentId: string,
    complianceName: string,
    businessProfile?: BusinessProfile
  ): Promise<DocumentAgentResponse> {
    const document = this.getDocument(documentId);
    
    if (!document) {
      return {
        success: false,
        error: 'Document not found',
        disclaimer: 'This is guidance based on publicly available information.'
      };
    }

    return await documentSubAgent.checkDocumentForCompliance(
      document.documentType,
      complianceName,
      businessProfile
    );
  }

  /**
   * Get missing documents for required compliances
   */
  async getMissingDocuments(
    userId: string,
    requiredCompliances: string[],
    businessProfile?: BusinessProfile
  ): Promise<DocumentAgentResponse> {
    const uploadedDocuments = this.getUserDocuments(userId);
    
    return await documentSubAgent.getMissingDocuments(
      requiredCompliances,
      uploadedDocuments,
      businessProfile
    );
  }

  /**
   * Delete a document
   */
  deleteDocument(documentId: string, userId: string): boolean {
    const document = this.documents.get(documentId);
    
    if (!document || document.userId !== userId) {
      return false;
    }

    // Delete file
    this.deleteFile(document.originalFileUrl);

    // Remove from stores
    this.documents.delete(documentId);
    
    const userDocs = this.userDocuments.get(userId) || [];
    this.userDocuments.set(
      userId,
      userDocs.filter(id => id !== documentId)
    );

    logger.info('Document deleted', { documentId, userId });
    return true;
  }

  /**
   * Delete file from disk
   */
  private deleteFile(filePath: string): void {
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch (error) {
      logger.warn('Failed to delete file', { filePath, error });
    }
  }

  /**
   * Get document types uploaded by user
   */
  getUploadedDocumentTypes(userId: string): DocumentType[] {
    return this.getUserDocuments(userId).map(doc => doc.documentType);
  }

  /**
   * Check if user has uploaded a specific document type
   */
  hasDocumentType(userId: string, documentType: DocumentType): boolean {
    return this.getUserDocuments(userId).some(doc => doc.documentType === documentType);
  }

  /**
   * Get summary of user's documents
   */
  getDocumentSummary(userId: string): {
    total: number;
    byType: Record<string, number>;
    byCategory: Record<string, number>;
  } {
    const docs = this.getUserDocuments(userId);
    const byType: Record<string, number> = {};
    const byCategory: Record<string, number> = {};

    for (const doc of docs) {
      byType[doc.documentType] = (byType[doc.documentType] || 0) + 1;
      if (doc.complianceMapping) {
        const category = doc.complianceMapping.category;
        byCategory[category] = (byCategory[category] || 0) + 1;
      }
    }

    return {
      total: docs.length,
      byType,
      byCategory
    };
  }

  /**
   * Get allowed file types
   */
  getAllowedFileTypes(): string[] {
    return [...this.allowedMimeTypes];
  }

  /**
   * Get max file size
   */
  getMaxFileSize(): number {
    return this.maxFileSize;
  }
}

export default new DocumentService();
