import logger from '../utils/logger';
import ocrExtractionAgent from './ocrExtractionAgent';
import documentClassifierAgent from './documentClassifierAgent';
import documentComplianceMapperAgent from './documentComplianceMapperAgent';
import documentExplainerAgent from './documentExplainerAgent';
import {
  DocumentType,
  DocumentAgentResponse,
  DocumentProcessingResult,
  DocumentQueryContext,
  OCRExtractionResult,
  DocumentClassificationResult,
  DocumentComplianceMapping,
  DocumentExplanation,
  UploadedDocument,
  BusinessProfile,
  Message
} from '../types';

/**
 * Document Sub-Agent (Primary Document Intelligence Coordinator)
 * 
 * This agent is invoked ONLY by the Master Agent, never directly by users.
 * It coordinates all document-related operations:
 * - OCR/Text Extraction
 * - Document Classification
 * - Compliance Mapping
 * - Document Explanation
 * - Document Q&A
 */
class DocumentSubAgent {
  private readonly name = 'Document Sub-Agent';
  private readonly DISCLAIMER = 'This is guidance based on publicly available information. Please verify with official sources before making decisions.';
  private readonly CONFIDENCE_THRESHOLD = 0.7;

  /**
   * Process a newly uploaded document
   * Main entry point for document uploads
   */
  async processDocument(
    filePath: string,
    mimeType: string,
    fileName: string,
    context?: {
      userId: string;
      sessionId: string;
      businessProfile?: BusinessProfile;
    }
  ): Promise<DocumentAgentResponse> {
    logger.info(`${this.name}: Processing document`, { fileName, mimeType });

    try {
      // Step 1: Extract text from document
      logger.info(`${this.name}: Step 1 - Text extraction`);
      const extraction = await ocrExtractionAgent.extractText(filePath, mimeType, fileName);
      
      // Validate extraction
      const extractionValidation = ocrExtractionAgent.validateExtraction(extraction);
      if (!extractionValidation.isValid) {
        return {
          success: false,
          error: extractionValidation.message,
          disclaimer: this.DISCLAIMER
        };
      }

      // Step 2: Classify the document
      logger.info(`${this.name}: Step 2 - Document classification`);
      const classification = await documentClassifierAgent.classify(extraction.rawText);

      // Step 3: Get compliance mapping
      logger.info(`${this.name}: Step 3 - Compliance mapping`);
      const complianceMapping = documentComplianceMapperAgent.getMapping(classification.documentType);

      // Step 4: Generate explanation
      logger.info(`${this.name}: Step 4 - Generating explanation`);
      const explanation = await documentExplainerAgent.explainInContext(
        classification.documentType,
        context?.businessProfile
      );

      // Build response
      const response: DocumentAgentResponse = {
        success: true,
        documentType: classification.documentType,
        classification,
        complianceMapping,
        explanation,
        suggestions: this.generateSuggestions(classification, complianceMapping, context?.businessProfile),
        disclaimer: this.DISCLAIMER
      };

      // Add user confirmation prompt if confidence is low
      if (classification.requiresUserConfirmation) {
        response.explanation = `⚠️ **Please confirm**: I detected this as **${classification.documentType}** with ${Math.round(classification.confidence * 100)}% confidence.\n\n` +
          `Is this correct? If not, please let me know what type of document this is.\n\n` +
          response.explanation;
      }

      logger.info(`${this.name}: Document processed successfully`, {
        documentType: classification.documentType,
        confidence: classification.confidence
      });

      return response;

    } catch (error: any) {
      logger.error(`${this.name}: Document processing failed`, { error: error.message });
      return {
        success: false,
        error: `Failed to process document: ${error.message}`,
        disclaimer: this.DISCLAIMER
      };
    }
  }

  /**
   * Process document from buffer (for direct API uploads)
   */
  async processDocumentFromBuffer(
    buffer: Buffer,
    mimeType: string,
    fileName: string,
    context?: {
      userId: string;
      sessionId: string;
      businessProfile?: BusinessProfile;
    }
  ): Promise<DocumentAgentResponse> {
    logger.info(`${this.name}: Processing document from buffer`, { fileName, mimeType });

    try {
      // Extract text from buffer
      const extraction = await ocrExtractionAgent.extractTextFromBuffer(buffer, mimeType, fileName);
      
      const extractionValidation = ocrExtractionAgent.validateExtraction(extraction);
      if (!extractionValidation.isValid) {
        return {
          success: false,
          error: extractionValidation.message,
          disclaimer: this.DISCLAIMER
        };
      }

      // Continue with classification and mapping
      const classification = await documentClassifierAgent.classify(extraction.rawText);
      const complianceMapping = documentComplianceMapperAgent.getMapping(classification.documentType);
      const explanation = await documentExplainerAgent.explainInContext(
        classification.documentType,
        context?.businessProfile
      );

      return {
        success: true,
        documentType: classification.documentType,
        classification,
        complianceMapping,
        explanation,
        suggestions: this.generateSuggestions(classification, complianceMapping, context?.businessProfile),
        disclaimer: this.DISCLAIMER
      };

    } catch (error: any) {
      logger.error(`${this.name}: Buffer processing failed`, { error: error.message });
      return {
        success: false,
        error: `Failed to process document: ${error.message}`,
        disclaimer: this.DISCLAIMER
      };
    }
  }

  /**
   * Handle document-related queries
   */
  async handleDocumentQuery(
    query: string,
    context: DocumentQueryContext
  ): Promise<DocumentAgentResponse> {
    logger.info(`${this.name}: Handling document query`, { query });

    try {
      const queryLower = query.toLowerCase();

      // Detect query type and route accordingly
      if (this.isDocumentIdentificationQuery(queryLower)) {
        return await this.handleIdentificationQuery(query, context);
      }

      if (this.isComplianceUsageQuery(queryLower)) {
        return await this.handleComplianceUsageQuery(query, context);
      }

      if (this.isMissingDocumentsQuery(queryLower)) {
        return await this.handleMissingDocumentsQuery(query, context);
      }

      // General document question
      return await this.handleGeneralDocumentQuery(query, context);

    } catch (error: any) {
      logger.error(`${this.name}: Query handling failed`, { error: error.message });
      return {
        success: false,
        error: `Failed to process query: ${error.message}`,
        disclaimer: this.DISCLAIMER
      };
    }
  }

  /**
   * Check if a specific document can be used for a compliance
   */
  async checkDocumentForCompliance(
    documentType: DocumentType,
    complianceName: string,
    businessProfile?: BusinessProfile
  ): Promise<DocumentAgentResponse> {
    logger.info(`${this.name}: Checking document for compliance`, { documentType, complianceName });

    const result = documentComplianceMapperAgent.canBeUsedFor(documentType, complianceName);
    const explanation = await documentExplainerAgent.explainInContext(
      documentType,
      businessProfile,
      complianceName
    );

    return {
      success: true,
      documentType,
      explanation,
      disclaimer: this.DISCLAIMER
    };
  }

  /**
   * Get missing documents for a business
   */
  async getMissingDocuments(
    requiredCompliances: string[],
    uploadedDocuments: UploadedDocument[],
    businessProfile?: BusinessProfile
  ): Promise<DocumentAgentResponse> {
    logger.info(`${this.name}: Finding missing documents`);

    const uploadedTypes = uploadedDocuments.map(d => d.documentType);
    const allMissing: Set<DocumentType> = new Set();
    const complianceDocMap: Record<string, { missing: DocumentType[]; uploaded: DocumentType[] }> = {};

    for (const compliance of requiredCompliances) {
      const result = documentComplianceMapperAgent.findMissingDocuments(compliance, uploadedTypes);
      complianceDocMap[compliance] = result;
      result.missing.forEach(doc => allMissing.add(doc));
    }

    // Build explanation
    let explanation = `📋 **Document Status for Your Compliances**\n\n`;
    
    for (const [compliance, docs] of Object.entries(complianceDocMap)) {
      explanation += `**${compliance}:**\n`;
      if (docs.uploaded.length > 0) {
        explanation += `✅ Have: ${docs.uploaded.join(', ')}\n`;
      }
      if (docs.missing.length > 0) {
        explanation += `❌ Need: ${docs.missing.join(', ')}\n`;
      }
      if (docs.missing.length === 0) {
        explanation += `✅ All required documents uploaded!\n`;
      }
      explanation += '\n';
    }

    const missingArray = Array.from(allMissing);
    if (missingArray.length > 0) {
      explanation += `\n**Overall Missing Documents:** ${missingArray.join(', ')}\n`;
      explanation += `\nWould you like me to explain any of these documents?`;
    } else {
      explanation += `\n🎉 Great news! You have all the required documents for your selected compliances!`;
    }

    return {
      success: true,
      explanation,
      missingDocuments: missingArray,
      disclaimer: this.DISCLAIMER
    };
  }

  // ============ Private Helper Methods ============

  private isDocumentIdentificationQuery(query: string): boolean {
    const patterns = [
      'is this',
      'what is this',
      'identify',
      'what document',
      'which document',
      'type of document'
    ];
    return patterns.some(p => query.includes(p));
  }

  private isComplianceUsageQuery(query: string): boolean {
    const patterns = [
      'can this be used',
      'can i use',
      'accepted for',
      'valid for',
      'required for',
      'needed for',
      'work for'
    ];
    return patterns.some(p => query.includes(p));
  }

  private isMissingDocumentsQuery(query: string): boolean {
    const patterns = [
      'missing',
      'what documents do i need',
      'which documents',
      'documents required',
      'what else do i need',
      'remaining documents'
    ];
    return patterns.some(p => query.includes(p));
  }

  private async handleIdentificationQuery(
    query: string,
    context: DocumentQueryContext
  ): Promise<DocumentAgentResponse> {
    // Check if there's a recently uploaded document
    const recentDoc = context.uploadedDocuments[context.uploadedDocuments.length - 1];
    
    if (!recentDoc) {
      return {
        success: true,
        explanation: "I don't see any recently uploaded document. Please upload a document first, and I'll help identify it.",
        disclaimer: this.DISCLAIMER
      };
    }

    const explanation = await documentExplainerAgent.explainInContext(
      recentDoc.documentType,
      context.businessProfile
    );

    return {
      success: true,
      documentType: recentDoc.documentType,
      explanation: `Yes, this appears to be a **${recentDoc.documentType}** (${Math.round(recentDoc.classification.confidence * 100)}% confidence).\n\n${explanation}`,
      disclaimer: this.DISCLAIMER
    };
  }

  private async handleComplianceUsageQuery(
    query: string,
    context: DocumentQueryContext
  ): Promise<DocumentAgentResponse> {
    // Extract compliance name from query
    const complianceKeywords = ['gst', 'fssai', 'shop act', 'trade license', 'msme', 'amazon', 'flipkart', 'swiggy', 'zomato'];
    let targetCompliance = '';
    
    for (const keyword of complianceKeywords) {
      if (query.includes(keyword)) {
        targetCompliance = keyword.toUpperCase();
        break;
      }
    }

    // Get recent document or ask which document
    const recentDoc = context.uploadedDocuments[context.uploadedDocuments.length - 1];
    
    if (!recentDoc) {
      return {
        success: true,
        explanation: "Please upload a document first, and I'll tell you what it can be used for.",
        disclaimer: this.DISCLAIMER
      };
    }

    return await this.checkDocumentForCompliance(
      recentDoc.documentType,
      targetCompliance || 'general',
      context.businessProfile
    );
  }

  private async handleMissingDocumentsQuery(
    query: string,
    context: DocumentQueryContext
  ): Promise<DocumentAgentResponse> {
    // Get required compliances from business profile or context
    const requiredCompliances = context.requiredCompliances?.map(c => c.compliance_name) || [];
    
    if (requiredCompliances.length === 0) {
      return {
        success: true,
        explanation: "I need to know your required compliances first. Could you tell me what type of business you're starting and in which state? I'll then be able to tell you exactly what documents you need.",
        disclaimer: this.DISCLAIMER
      };
    }

    return await this.getMissingDocuments(
      requiredCompliances,
      context.uploadedDocuments,
      context.businessProfile
    );
  }

  private async handleGeneralDocumentQuery(
    query: string,
    context: DocumentQueryContext
  ): Promise<DocumentAgentResponse> {
    // Get the most recent document for context
    const recentDoc = context.uploadedDocuments[context.uploadedDocuments.length - 1];
    const documentType = recentDoc?.documentType || DocumentType.UNKNOWN;

    const answer = await documentExplainerAgent.answerDocumentQuestion(
      query,
      documentType,
      context.businessProfile,
      context.uploadedDocuments.map(d => d.documentType)
    );

    return {
      success: true,
      explanation: answer,
      disclaimer: this.DISCLAIMER
    };
  }

  private generateSuggestions(
    classification: DocumentClassificationResult,
    mapping: DocumentComplianceMapping,
    businessProfile?: BusinessProfile
  ): string[] {
    const suggestions: string[] = [];

    // Suggest based on document type
    if (classification.documentType === DocumentType.AADHAAR_CARD) {
      suggestions.push("Upload your PAN card next for GST registration");
    }

    if (classification.documentType === DocumentType.PAN_CARD) {
      suggestions.push("You'll also need address proof for GST registration");
    }

    // Suggest based on business profile
    if (businessProfile?.sells_food && !mapping.usedFor.some(u => u.toLowerCase().includes('fssai'))) {
      suggestions.push("For your food business, you'll also need FSSAI-specific documents");
    }

    if (businessProfile?.target_platforms?.includes('amazon') || businessProfile?.target_platforms?.includes('flipkart')) {
      suggestions.push("For e-commerce platforms, you'll need GST certificate and cancelled cheque");
    }

    // General suggestion
    if (suggestions.length === 0) {
      suggestions.push("Upload more documents to complete your compliance requirements");
    }

    return suggestions;
  }

  /**
   * Get full processing result (for detailed API response)
   */
  async getFullProcessingResult(
    filePath: string,
    mimeType: string,
    fileName: string
  ): Promise<DocumentProcessingResult | null> {
    try {
      const extraction = await ocrExtractionAgent.extractText(filePath, mimeType, fileName);
      
      if (extraction.error || !extraction.rawText) {
        return null;
      }

      const classification = await documentClassifierAgent.classify(extraction.rawText);
      const complianceMapping = documentComplianceMapperAgent.getMapping(classification.documentType);
      const explanation = documentExplainerAgent.getExplanation(classification.documentType);

      return {
        extraction,
        classification,
        complianceMapping,
        explanation
      };
    } catch (error) {
      logger.error(`${this.name}: Full processing failed`, { error });
      return null;
    }
  }
}

export default new DocumentSubAgent();
