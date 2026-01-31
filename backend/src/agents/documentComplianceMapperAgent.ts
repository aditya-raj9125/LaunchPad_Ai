import logger from '../utils/logger';
import { DocumentType, DocumentComplianceMapping } from '../types';

/**
 * Document-Compliance Mapper Agent
 * Maps documents to their compliance/license uses
 * Uses deterministic rules - NEVER invents requirements
 */
class DocumentComplianceMapperAgent {
  private readonly name = 'Document Compliance Mapper Agent';

  // Definitive document-to-compliance mapping based on Indian regulations
  private readonly complianceMappings: Record<DocumentType, DocumentComplianceMapping> = {
    [DocumentType.AADHAAR_CARD]: {
      document: DocumentType.AADHAAR_CARD,
      category: 'identity',
      description: 'Government-issued unique identity document with 12-digit UID number',
      usedFor: [
        'GST Registration',
        'FSSAI License',
        'Shop & Establishment Registration',
        'MSME/Udyam Registration',
        'Bank Account Opening',
        'PAN Card Application',
        'Trade License',
        'Amazon Seller Registration',
        'Flipkart Seller Registration',
        'Swiggy Partner Registration',
        'Zomato Partner Registration'
      ],
      notUsedFor: [
        'Fire Safety NOC',
        'Building Plan Approval',
        'Environmental Clearance'
      ]
    },
    [DocumentType.PAN_CARD]: {
      document: DocumentType.PAN_CARD,
      category: 'identity',
      description: 'Permanent Account Number card issued by Income Tax Department',
      usedFor: [
        'GST Registration',
        'FSSAI License',
        'Bank Account Opening',
        'Company Registration',
        'Partnership Firm Registration',
        'Income Tax Filing',
        'TDS/TCS Registration',
        'Amazon Seller Registration',
        'Flipkart Seller Registration',
        'Import Export Code (IEC)',
        'MSME/Udyam Registration'
      ],
      notUsedFor: [
        'Shop & Establishment (identity only)',
        'Fire Safety NOC',
        'Health License'
      ]
    },
    [DocumentType.PASSPORT]: {
      document: DocumentType.PASSPORT,
      category: 'identity',
      description: 'Travel document issued by Government of India',
      usedFor: [
        'GST Registration (as identity proof)',
        'Bank Account Opening',
        'Company Director KYC',
        'Import Export Code (IEC)'
      ],
      notUsedFor: [
        'FSSAI License (Aadhaar/Voter ID preferred)',
        'Shop & Establishment',
        'MSME Registration'
      ]
    },
    [DocumentType.VOTER_ID]: {
      document: DocumentType.VOTER_ID,
      category: 'identity',
      description: 'Electoral Photo Identity Card (EPIC) issued by Election Commission',
      usedFor: [
        'GST Registration',
        'FSSAI License',
        'Shop & Establishment Registration',
        'Bank Account Opening',
        'Trade License'
      ],
      notUsedFor: [
        'PAN Application (not accepted)',
        'Company Registration'
      ]
    },
    [DocumentType.DRIVING_LICENSE]: {
      document: DocumentType.DRIVING_LICENSE,
      category: 'identity',
      description: 'License to drive motor vehicles issued by RTO',
      usedFor: [
        'GST Registration (as identity proof)',
        'Bank Account Opening',
        'Delivery Partner Registration'
      ],
      notUsedFor: [
        'FSSAI License',
        'Company Registration',
        'MSME Registration'
      ]
    },
    [DocumentType.BANK_STATEMENT]: {
      document: DocumentType.BANK_STATEMENT,
      category: 'financial',
      description: 'Statement of bank account transactions',
      usedFor: [
        'Business Loan Application',
        'Credit Assessment',
        'GST Registration (address proof)',
        'NBFC Loan Application',
        'Amazon Seller Verification',
        'Flipkart Seller Verification'
      ],
      notUsedFor: [
        'Identity Proof',
        'FSSAI License',
        'Shop & Establishment'
      ]
    },
    [DocumentType.CANCELLED_CHEQUE]: {
      document: DocumentType.CANCELLED_CHEQUE,
      category: 'financial',
      description: 'Cancelled cheque for bank account verification',
      usedFor: [
        'GST Registration (bank details)',
        'Amazon Seller Registration',
        'Flipkart Seller Registration',
        'Payment Gateway Setup',
        'FSSAI License (bank verification)',
        'Business Loan Application'
      ],
      notUsedFor: [
        'Identity Proof',
        'Address Proof',
        'Trade License'
      ]
    },
    [DocumentType.RENT_AGREEMENT]: {
      document: DocumentType.RENT_AGREEMENT,
      category: 'address',
      description: 'Legal agreement between landlord and tenant for premises',
      usedFor: [
        'GST Registration (place of business)',
        'FSSAI License',
        'Shop & Establishment Registration',
        'Trade License',
        'Fire Safety NOC',
        'Health License',
        'Signage License'
      ],
      notUsedFor: [
        'Identity Proof',
        'PAN Application'
      ]
    },
    [DocumentType.ELECTRICITY_BILL]: {
      document: DocumentType.ELECTRICITY_BILL,
      category: 'address',
      description: 'Utility bill as proof of premises address',
      usedFor: [
        'GST Registration (address proof)',
        'FSSAI License',
        'Shop & Establishment Registration',
        'Trade License',
        'Bank Account Opening (address proof)'
      ],
      notUsedFor: [
        'Identity Proof',
        'Fire Safety NOC',
        'Building Approval'
      ]
    },
    [DocumentType.PROPERTY_TAX_RECEIPT]: {
      document: DocumentType.PROPERTY_TAX_RECEIPT,
      category: 'address',
      description: 'Receipt for property tax paid to municipal corporation',
      usedFor: [
        'GST Registration (owned premises)',
        'Trade License',
        'Shop & Establishment Registration',
        'Building Plan Approval',
        'Fire Safety NOC'
      ],
      notUsedFor: [
        'Identity Proof',
        'FSSAI License (additional docs needed)'
      ]
    },
    [DocumentType.GST_CERTIFICATE]: {
      document: DocumentType.GST_CERTIFICATE,
      category: 'license',
      description: 'GST Registration Certificate with GSTIN',
      usedFor: [
        'Amazon Seller Registration',
        'Flipkart Seller Registration',
        'B2B Transactions',
        'Input Tax Credit Claims',
        'Government Tender Participation',
        'Import/Export',
        'FSSAI State/Central License'
      ],
      notUsedFor: [
        'Identity Proof',
        'Address Proof',
        'Bank Account Opening'
      ]
    },
    [DocumentType.FSSAI_LICENSE]: {
      document: DocumentType.FSSAI_LICENSE,
      category: 'license',
      description: 'Food Safety and Standards Authority of India License',
      usedFor: [
        'Swiggy Partner Registration',
        'Zomato Partner Registration',
        'Amazon Food Selling',
        'Flipkart Food Selling',
        'Restaurant Operation',
        'Food Manufacturing',
        'Food Import'
      ],
      notUsedFor: [
        'Non-food Business',
        'GST Registration',
        'Identity Proof'
      ]
    },
    [DocumentType.SHOP_ACT_LICENSE]: {
      document: DocumentType.SHOP_ACT_LICENSE,
      category: 'license',
      description: 'Shop & Establishment Registration Certificate',
      usedFor: [
        'PF/ESI Registration',
        'Labour Law Compliance',
        'Business Bank Account',
        'Trade License Application',
        'GST Registration Support'
      ],
      notUsedFor: [
        'Identity Proof',
        'E-commerce Platform Registration',
        'FSSAI License'
      ]
    },
    [DocumentType.TRADE_LICENSE]: {
      document: DocumentType.TRADE_LICENSE,
      category: 'license',
      description: 'License to conduct trade/business from municipal authority',
      usedFor: [
        'Business Operation Authorization',
        'Signage Permission',
        'Government Contracts',
        'Tender Applications'
      ],
      notUsedFor: [
        'Identity Proof',
        'E-commerce Registration',
        'GST Registration'
      ]
    },
    [DocumentType.FIRE_NOC]: {
      document: DocumentType.FIRE_NOC,
      category: 'license',
      description: 'No Objection Certificate from Fire Department',
      usedFor: [
        'Restaurant License',
        'Hotel License',
        'Factory License',
        'Commercial Building Occupancy',
        'FSSAI State/Central License (for larger premises)'
      ],
      notUsedFor: [
        'Home-based Business',
        'Small Retail Shop',
        'Online-only Business'
      ]
    },
    [DocumentType.PARTNERSHIP_DEED]: {
      document: DocumentType.PARTNERSHIP_DEED,
      category: 'business',
      description: 'Legal agreement between partners of a partnership firm',
      usedFor: [
        'Partnership Firm Registration',
        'GST Registration',
        'Bank Account Opening',
        'PAN Application (Firm)',
        'FSSAI License',
        'Trade License'
      ],
      notUsedFor: [
        'Individual Identity Proof',
        'Address Proof'
      ]
    },
    [DocumentType.MOA_AOA]: {
      document: DocumentType.MOA_AOA,
      category: 'business',
      description: 'Memorandum and Articles of Association for companies',
      usedFor: [
        'Company Registration (MCA)',
        'Bank Account Opening',
        'GST Registration',
        'Statutory Compliance'
      ],
      notUsedFor: [
        'Proprietorship/Partnership',
        'Identity Proof',
        'FSSAI License'
      ]
    },
    [DocumentType.CERTIFICATE_OF_INCORPORATION]: {
      document: DocumentType.CERTIFICATE_OF_INCORPORATION,
      category: 'business',
      description: 'Certificate of company registration from MCA',
      usedFor: [
        'GST Registration',
        'Bank Account Opening',
        'FSSAI License',
        'Import Export Code',
        'Trademark Registration',
        'Amazon/Flipkart Registration'
      ],
      notUsedFor: [
        'Proprietorship/Partnership',
        'Individual KYC'
      ]
    },
    [DocumentType.BOARD_RESOLUTION]: {
      document: DocumentType.BOARD_RESOLUTION,
      category: 'business',
      description: 'Resolution passed by company board of directors',
      usedFor: [
        'Bank Account Opening (Company)',
        'Authorized Signatory Appointment',
        'Loan Application',
        'GST Registration (Authorized Person)'
      ],
      notUsedFor: [
        'Proprietorship/Partnership',
        'Identity Proof',
        'FSSAI License'
      ]
    },
    [DocumentType.PHOTOGRAPH]: {
      document: DocumentType.PHOTOGRAPH,
      category: 'other',
      description: 'Passport-size photograph of applicant/proprietor',
      usedFor: [
        'GST Registration',
        'FSSAI License',
        'Shop & Establishment',
        'PAN Card Application',
        'Trade License',
        'All License Applications'
      ],
      notUsedFor: [
        'Identity Verification (alone)',
        'Address Proof',
        'Business Verification'
      ]
    },
    [DocumentType.UNKNOWN]: {
      document: DocumentType.UNKNOWN,
      category: 'other',
      description: 'Document type could not be identified',
      usedFor: [],
      notUsedFor: []
    }
  };

  /**
   * Get compliance mapping for a document type
   */
  getMapping(documentType: DocumentType): DocumentComplianceMapping {
    logger.info(`${this.name}: Getting mapping for ${documentType}`);
    return this.complianceMappings[documentType] || this.complianceMappings[DocumentType.UNKNOWN];
  }

  /**
   * Check if a document can be used for a specific compliance
   */
  canBeUsedFor(documentType: DocumentType, complianceName: string): {
    canUse: boolean;
    reason: string;
  } {
    const mapping = this.getMapping(documentType);
    
    const normalizedCompliance = complianceName.toLowerCase();
    
    // Check usedFor
    for (const use of mapping.usedFor) {
      if (use.toLowerCase().includes(normalizedCompliance) || 
          normalizedCompliance.includes(use.toLowerCase())) {
        return {
          canUse: true,
          reason: `${documentType} can be used for ${complianceName}`
        };
      }
    }

    // Check notUsedFor
    for (const notUse of mapping.notUsedFor) {
      if (notUse.toLowerCase().includes(normalizedCompliance) ||
          normalizedCompliance.includes(notUse.toLowerCase())) {
        return {
          canUse: false,
          reason: `${documentType} is not accepted for ${complianceName}`
        };
      }
    }

    return {
      canUse: false,
      reason: `No clear mapping found for ${documentType} and ${complianceName}. Please verify requirements.`
    };
  }

  /**
   * Get all compliances that accept a document
   */
  getAcceptingCompliances(documentType: DocumentType): string[] {
    const mapping = this.getMapping(documentType);
    return mapping.usedFor;
  }

  /**
   * Find which documents are needed for a compliance
   */
  getRequiredDocumentsForCompliance(complianceName: string): DocumentType[] {
    const requiredDocs: DocumentType[] = [];
    
    for (const [docType, mapping] of Object.entries(this.complianceMappings)) {
      const normalizedCompliance = complianceName.toLowerCase();
      
      for (const use of mapping.usedFor) {
        if (use.toLowerCase().includes(normalizedCompliance) ||
            normalizedCompliance.includes(use.toLowerCase())) {
          requiredDocs.push(docType as DocumentType);
          break;
        }
      }
    }

    return requiredDocs;
  }

  /**
   * Find missing documents for a compliance based on uploaded documents
   */
  findMissingDocuments(
    complianceName: string,
    uploadedDocuments: DocumentType[]
  ): { missing: DocumentType[]; uploaded: DocumentType[] } {
    const required = this.getRequiredDocumentsForCompliance(complianceName);
    const uploadedSet = new Set(uploadedDocuments);
    
    const missing = required.filter(doc => !uploadedSet.has(doc));
    const uploaded = required.filter(doc => uploadedSet.has(doc));
    
    return { missing, uploaded };
  }

  /**
   * Get document category
   */
  getDocumentCategory(documentType: DocumentType): string {
    const mapping = this.getMapping(documentType);
    return mapping.category;
  }
}

export default new DocumentComplianceMapperAgent();
