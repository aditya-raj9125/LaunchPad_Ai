import logger from '../utils/logger';
import llmProvider from '../utils/llmProvider';
import { DocumentType, DocumentExplanation, DocumentComplianceMapping, BusinessProfile } from '../types';
import documentComplianceMapperAgent from './documentComplianceMapperAgent';

/**
 * Document Explainer Agent
 * Explains document relevance in plain, user-friendly language
 * Provides context-aware explanations based on business profile
 */
class DocumentExplainerAgent {
  private readonly name = 'Document Explainer Agent';
  private readonly DISCLAIMER = 'This is guidance based on publicly available information. Please verify with official sources before making decisions.';

  // Pre-defined explanations for common documents
  private readonly documentExplanations: Partial<Record<DocumentType, DocumentExplanation>> = {
    [DocumentType.AADHAAR_CARD]: {
      documentType: DocumentType.AADHAAR_CARD,
      whatItIs: 'Aadhaar is a 12-digit unique identity number issued by UIDAI to all Indian residents. It serves as proof of identity and address.',
      primaryUse: 'Primary identity document for most government and business registrations in India.',
      complianceRelevance: ['GST Registration', 'FSSAI License', 'MSME Registration', 'Bank Account', 'E-commerce Seller Registration'],
      tips: [
        'Keep your Aadhaar updated with current address',
        'You can use masked Aadhaar (last 4 digits visible) for added security',
        'Aadhaar can be used for eKYC in most online registrations'
      ],
      disclaimer: this.DISCLAIMER
    },
    [DocumentType.PAN_CARD]: {
      documentType: DocumentType.PAN_CARD,
      whatItIs: 'PAN (Permanent Account Number) is a 10-character alphanumeric identifier issued by the Income Tax Department.',
      primaryUse: 'Required for all financial transactions above specified limits and tax-related activities.',
      complianceRelevance: ['GST Registration', 'Company Registration', 'Bank Account', 'Income Tax Filing', 'E-commerce Registration'],
      tips: [
        'PAN is mandatory for GST registration',
        'Link your PAN with Aadhaar to keep it active',
        'Business PAN is different from personal PAN'
      ],
      disclaimer: this.DISCLAIMER
    },
    [DocumentType.GST_CERTIFICATE]: {
      documentType: DocumentType.GST_CERTIFICATE,
      whatItIs: 'GST Registration Certificate is issued by the government containing your 15-digit GSTIN (GST Identification Number).',
      primaryUse: 'Legal authorization to collect GST, claim input tax credit, and conduct inter-state business.',
      complianceRelevance: ['E-commerce Selling', 'B2B Transactions', 'Inter-state Trade', 'Government Contracts'],
      tips: [
        'Display GST certificate at your place of business',
        'GSTIN is required for selling on Amazon/Flipkart',
        'File GST returns on time to avoid penalties'
      ],
      disclaimer: this.DISCLAIMER
    },
    [DocumentType.FSSAI_LICENSE]: {
      documentType: DocumentType.FSSAI_LICENSE,
      whatItIs: 'FSSAI License is issued by the Food Safety and Standards Authority of India for food businesses.',
      primaryUse: 'Legal authorization to manufacture, store, distribute, or sell food products.',
      complianceRelevance: ['Food Delivery (Swiggy/Zomato)', 'Restaurant', 'Food Manufacturing', 'Food Retail', 'Cloud Kitchen'],
      tips: [
        'Display FSSAI license number on all food packaging',
        'Choose the right license type: Basic, State, or Central',
        'Renew before expiry to avoid business disruption'
      ],
      disclaimer: this.DISCLAIMER
    },
    [DocumentType.RENT_AGREEMENT]: {
      documentType: DocumentType.RENT_AGREEMENT,
      whatItIs: 'A legal document that establishes the rental terms between a landlord (lessor) and tenant (lessee) for business premises.',
      primaryUse: 'Proof of business address/premises for registrations and licenses.',
      complianceRelevance: ['GST Registration', 'Shop & Establishment', 'FSSAI License', 'Trade License'],
      tips: [
        'Get the rent agreement registered for better legal validity',
        'Include NOC from landlord for business use',
        'Keep rent agreement less than 11 months to avoid stamp duty (in most states)'
      ],
      disclaimer: this.DISCLAIMER
    },
    [DocumentType.SHOP_ACT_LICENSE]: {
      documentType: DocumentType.SHOP_ACT_LICENSE,
      whatItIs: 'Shop & Establishment License is issued under the Shops and Establishments Act of your state.',
      primaryUse: 'Legal registration of your business establishment for labour law compliance.',
      complianceRelevance: ['Employee Hiring', 'PF/ESI Registration', 'Working Hours Compliance', 'Bank Account'],
      tips: [
        'Required if you have any employees',
        'Display at a visible place in your shop',
        'Rules vary by state - check your state\'s requirements'
      ],
      disclaimer: this.DISCLAIMER
    },
    [DocumentType.BANK_STATEMENT]: {
      documentType: DocumentType.BANK_STATEMENT,
      whatItIs: 'An official document from your bank showing account transactions over a period.',
      primaryUse: 'Financial proof for loan applications, address verification, and business transactions.',
      complianceRelevance: ['Business Loan', 'GST Registration (address proof)', 'E-commerce Verification'],
      tips: [
        'Keep statements for at least 6 months for loan applications',
        'Can be used as address proof if account is 3+ months old',
        'Get it on bank letterhead with stamp'
      ],
      disclaimer: this.DISCLAIMER
    },
    [DocumentType.CANCELLED_CHEQUE]: {
      documentType: DocumentType.CANCELLED_CHEQUE,
      whatItIs: 'A cheque with "CANCELLED" written across it, used to verify bank account details.',
      primaryUse: 'Bank account verification for GST, e-commerce platforms, and payment setups.',
      complianceRelevance: ['GST Registration', 'Amazon/Flipkart Seller', 'Payment Gateway', 'FSSAI License'],
      tips: [
        'Write CANCELLED clearly across the cheque',
        'Ensure account holder name matches business name',
        'Keep it in color - many platforms don\'t accept B&W scans'
      ],
      disclaimer: this.DISCLAIMER
    }
  };

  /**
   * Get explanation for a document type
   */
  getExplanation(documentType: DocumentType): DocumentExplanation {
    logger.info(`${this.name}: Getting explanation for ${documentType}`);

    // Return pre-defined explanation if available
    if (this.documentExplanations[documentType]) {
      return this.documentExplanations[documentType]!;
    }

    // Generate basic explanation from compliance mapping
    const mapping = documentComplianceMapperAgent.getMapping(documentType);
    
    return {
      documentType,
      whatItIs: mapping.description,
      primaryUse: `Used as ${mapping.category} proof for various registrations.`,
      complianceRelevance: mapping.usedFor.slice(0, 5),
      tips: [],
      disclaimer: this.DISCLAIMER
    };
  }

  /**
   * Generate context-aware explanation based on business profile
   */
  async explainInContext(
    documentType: DocumentType,
    businessProfile?: BusinessProfile,
    targetCompliance?: string
  ): Promise<string> {
    logger.info(`${this.name}: Generating contextual explanation`, {
      documentType,
      hasBusinessProfile: !!businessProfile,
      targetCompliance
    });

    const baseExplanation = this.getExplanation(documentType);
    const mapping = documentComplianceMapperAgent.getMapping(documentType);

    let explanation = `📄 **${documentType}**\n\n`;
    explanation += `${baseExplanation.whatItIs}\n\n`;

    // Add relevance to target compliance if specified
    if (targetCompliance) {
      const canUse = documentComplianceMapperAgent.canBeUsedFor(documentType, targetCompliance);
      if (canUse.canUse) {
        explanation += `✅ **Good news!** This document can be used for ${targetCompliance}.\n\n`;
      } else {
        explanation += `❌ **Note:** ${canUse.reason}\n\n`;
      }
    }

    // Add business-specific relevance
    if (businessProfile) {
      explanation += `**Relevance to your business:**\n`;
      
      if (businessProfile.sells_food && mapping.usedFor.some(u => u.toLowerCase().includes('fssai'))) {
        explanation += `• Since you sell food, this is important for your FSSAI license application.\n`;
      }
      
      if (businessProfile.target_platforms?.length && mapping.usedFor.some(u => 
        u.toLowerCase().includes('amazon') || u.toLowerCase().includes('flipkart')
      )) {
        explanation += `• Required for your platform registrations: ${businessProfile.target_platforms.join(', ')}\n`;
      }

      if (businessProfile.annual_turnover && businessProfile.annual_turnover > 2000000) {
        if (mapping.usedFor.some(u => u.toLowerCase().includes('gst'))) {
          explanation += `• With your turnover, GST registration is mandatory - this document helps.\n`;
        }
      }
      
      explanation += '\n';
    }

    // Add tips
    if (baseExplanation.tips.length > 0) {
      explanation += `**Tips:**\n`;
      baseExplanation.tips.forEach(tip => {
        explanation += `💡 ${tip}\n`;
      });
      explanation += '\n';
    }

    // Add uses
    explanation += `**Can be used for:**\n`;
    mapping.usedFor.slice(0, 6).forEach(use => {
      explanation += `• ${use}\n`;
    });

    explanation += `\n⚠️ ${this.DISCLAIMER}`;

    return explanation;
  }

  /**
   * Answer a specific question about a document
   */
  async answerDocumentQuestion(
    question: string,
    documentType: DocumentType,
    businessProfile?: BusinessProfile,
    uploadedDocuments?: DocumentType[]
  ): Promise<string> {
    logger.info(`${this.name}: Answering document question`, { question, documentType });

    const mapping = documentComplianceMapperAgent.getMapping(documentType);
    
    // Build context for LLM
    const context = {
      documentType,
      category: mapping.category,
      usedFor: mapping.usedFor,
      notUsedFor: mapping.notUsedFor,
      businessProfile: businessProfile ? {
        type: businessProfile.business_type,
        state: businessProfile.state,
        sellsFood: businessProfile.sells_food,
        platforms: businessProfile.target_platforms
      } : null,
      otherDocuments: uploadedDocuments || []
    };

    const prompt = `Answer this question about a document:

QUESTION: "${question}"

DOCUMENT: ${documentType}
CATEGORY: ${mapping.category}
CAN BE USED FOR: ${mapping.usedFor.join(', ')}
CANNOT BE USED FOR: ${mapping.notUsedFor.join(', ')}

${businessProfile ? `BUSINESS CONTEXT:
- Type: ${businessProfile.business_type || 'Not specified'}
- State: ${businessProfile.state || 'Not specified'}
- Sells Food: ${businessProfile.sells_food ? 'Yes' : 'No'}
- Target Platforms: ${businessProfile.target_platforms?.join(', ') || 'None specified'}` : ''}

${uploadedDocuments?.length ? `OTHER UPLOADED DOCUMENTS: ${uploadedDocuments.join(', ')}` : ''}

Provide a clear, helpful answer. Be specific about whether the document can be used and for what. Never give legal advice - only factual information about document usage.`;

    try {
      const response = await llmProvider.generateText(
        prompt,
        `You are a helpful document advisor for Indian businesses. Answer questions about document usage for business registrations and compliance. Be factual, clear, and never give legal advice. Always remind users to verify with official sources.`,
        { temperature: 0.4, max_tokens: 500 }
      );

      return response.content + `\n\n⚠️ ${this.DISCLAIMER}`;

    } catch (error: any) {
      logger.error(`${this.name}: Question answering failed`, { error: error.message });
      
      // Fallback to basic response
      return this.generateFallbackAnswer(question, documentType, mapping);
    }
  }

  /**
   * Generate fallback answer when LLM fails
   */
  private generateFallbackAnswer(
    question: string,
    documentType: DocumentType,
    mapping: DocumentComplianceMapping
  ): string {
    const questionLower = question.toLowerCase();

    // Check for common question patterns
    if (questionLower.includes('fssai')) {
      const canUse = mapping.usedFor.some(u => u.toLowerCase().includes('fssai'));
      return canUse 
        ? `Yes, ${documentType} can be used for FSSAI license application.\n\n⚠️ ${this.DISCLAIMER}`
        : `${documentType} is typically not required for FSSAI license. Please check the official FSSAI portal for exact requirements.\n\n⚠️ ${this.DISCLAIMER}`;
    }

    if (questionLower.includes('gst')) {
      const canUse = mapping.usedFor.some(u => u.toLowerCase().includes('gst'));
      return canUse
        ? `Yes, ${documentType} can be used for GST registration.\n\n⚠️ ${this.DISCLAIMER}`
        : `${documentType} may not be the primary document for GST registration. Please verify on the GST portal.\n\n⚠️ ${this.DISCLAIMER}`;
    }

    // Generic response
    return `${documentType} is a ${mapping.category} document that can be used for: ${mapping.usedFor.slice(0, 3).join(', ')}.\n\n⚠️ ${this.DISCLAIMER}`;
  }

  /**
   * Get the standard disclaimer
   */
  getDisclaimer(): string {
    return this.DISCLAIMER;
  }
}

export default new DocumentExplainerAgent();
