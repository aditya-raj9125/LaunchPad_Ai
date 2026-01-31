import logger from '../utils/logger';
import llmProvider from '../utils/llmProvider';
import { DocumentType, DocumentClassificationResult } from '../types';

/**
 * Document Classifier Agent
 * Identifies document type using pattern matching, keyword detection, and LLM validation
 */
class DocumentClassifierAgent {
  private readonly name = 'Document Classifier Agent';
  private readonly CONFIDENCE_THRESHOLD = 0.7;

  // Document patterns for rule-based classification
  private readonly documentPatterns: Record<string, {
    keywords: string[];
    patterns: RegExp[];
    documentType: DocumentType;
  }> = {
    aadhaar: {
      keywords: ['aadhaar', 'आधार', 'uidai', 'unique identification', 'enrolment', 'vid'],
      patterns: [
        /\d{4}\s?\d{4}\s?\d{4}/, // Aadhaar number format
        /aadhaar/i,
        /आधार/,
        /uidai/i
      ],
      documentType: DocumentType.AADHAAR_CARD
    },
    pan: {
      keywords: ['permanent account number', 'income tax', 'pan', 'पैन'],
      patterns: [
        /[A-Z]{3}[ABCFGHLJPTF][A-Z]\d{4}[A-Z]/, // PAN format: ABCDE1234F
        /permanent\s+account\s+number/i,
        /income\s+tax\s+department/i
      ],
      documentType: DocumentType.PAN_CARD
    },
    passport: {
      keywords: ['passport', 'republic of india', 'travel document', 'पासपोर्ट'],
      patterns: [
        /passport\s*no/i,
        /republic\s+of\s+india/i,
        /[A-Z]\d{7}/ // Passport number format
      ],
      documentType: DocumentType.PASSPORT
    },
    voter_id: {
      keywords: ['election commission', 'voter', 'electors photo', 'epic', 'निर्वाचन'],
      patterns: [
        /election\s+commission/i,
        /voter.*id/i,
        /epic/i,
        /[A-Z]{3}\d{7}/ // Voter ID format
      ],
      documentType: DocumentType.VOTER_ID
    },
    driving_license: {
      keywords: ['driving licence', 'license', 'motor vehicle', 'transport', 'ड्राइविंग'],
      patterns: [
        /driving\s+licen[cs]e/i,
        /motor\s+vehicle/i,
        /dl\s*no/i,
        /[A-Z]{2}\d{2}\s?\d{11}/ // DL format
      ],
      documentType: DocumentType.DRIVING_LICENSE
    },
    bank_statement: {
      keywords: ['bank statement', 'account statement', 'transaction', 'balance', 'credited', 'debited'],
      patterns: [
        /account\s+statement/i,
        /opening\s+balance/i,
        /closing\s+balance/i,
        /credit|debit/i
      ],
      documentType: DocumentType.BANK_STATEMENT
    },
    cancelled_cheque: {
      keywords: ['cancelled', 'cheque', 'ifsc', 'micr', 'account number'],
      patterns: [
        /cancelled/i,
        /ifsc\s*:?\s*[A-Z]{4}0[A-Z0-9]{6}/i,
        /micr/i
      ],
      documentType: DocumentType.CANCELLED_CHEQUE
    },
    rent_agreement: {
      keywords: ['rent agreement', 'lease', 'landlord', 'tenant', 'premises', 'rental'],
      patterns: [
        /rent\s+agreement/i,
        /lease\s+agreement/i,
        /landlord.*tenant/i,
        /rental\s+agreement/i
      ],
      documentType: DocumentType.RENT_AGREEMENT
    },
    electricity_bill: {
      keywords: ['electricity', 'power', 'units consumed', 'meter', 'billing', 'kwh'],
      patterns: [
        /electricity\s+bill/i,
        /units\s+consumed/i,
        /meter\s+reading/i,
        /kwh|kilowatt/i
      ],
      documentType: DocumentType.ELECTRICITY_BILL
    },
    gst_certificate: {
      keywords: ['gst', 'goods and services tax', 'gstin', 'registration certificate'],
      patterns: [
        /gstin\s*:?\s*\d{2}[A-Z]{5}\d{4}[A-Z]\d[A-Z\d]{2}/i, // GSTIN format
        /goods\s+and\s+services\s+tax/i,
        /gst\s+registration/i
      ],
      documentType: DocumentType.GST_CERTIFICATE
    },
    fssai: {
      keywords: ['fssai', 'food safety', 'food license', 'food business'],
      patterns: [
        /fssai/i,
        /food\s+safety/i,
        /\d{14}/ // FSSAI license number (14 digits)
      ],
      documentType: DocumentType.FSSAI_LICENSE
    },
    shop_act: {
      keywords: ['shop', 'establishment', 'registration', 'shop act'],
      patterns: [
        /shop.*establishment/i,
        /shop\s+act/i,
        /registration\s+certificate/i
      ],
      documentType: DocumentType.SHOP_ACT_LICENSE
    },
    trade_license: {
      keywords: ['trade license', 'municipal', 'corporation', 'trade certificate'],
      patterns: [
        /trade\s+licen[sc]e/i,
        /municipal\s+corporation/i
      ],
      documentType: DocumentType.TRADE_LICENSE
    },
    fire_noc: {
      keywords: ['fire', 'noc', 'fire safety', 'fire department', 'no objection'],
      patterns: [
        /fire\s+safety/i,
        /fire\s+department/i,
        /no\s+objection\s+certificate/i
      ],
      documentType: DocumentType.FIRE_NOC
    },
    incorporation: {
      keywords: ['incorporation', 'registrar of companies', 'roc', 'company', 'cin'],
      patterns: [
        /certificate\s+of\s+incorporation/i,
        /registrar\s+of\s+companies/i,
        /cin\s*:?\s*[A-Z]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}/i
      ],
      documentType: DocumentType.CERTIFICATE_OF_INCORPORATION
    },
    partnership_deed: {
      keywords: ['partnership', 'deed', 'partners', 'partnership firm'],
      patterns: [
        /partnership\s+deed/i,
        /partner.*agreement/i
      ],
      documentType: DocumentType.PARTNERSHIP_DEED
    },
    moa_aoa: {
      keywords: ['memorandum', 'articles', 'association', 'moa', 'aoa'],
      patterns: [
        /memorandum\s+of\s+association/i,
        /articles\s+of\s+association/i,
        /moa|aoa/i
      ],
      documentType: DocumentType.MOA_AOA
    }
  };

  /**
   * Classify a document based on extracted text
   */
  async classify(extractedText: string): Promise<DocumentClassificationResult> {
    logger.info(`${this.name}: Starting classification`);

    if (!extractedText || extractedText.length < 10) {
      return {
        documentType: DocumentType.UNKNOWN,
        confidence: 0,
        matchedPatterns: [],
        requiresUserConfirmation: true
      };
    }

    const textLower = extractedText.toLowerCase();

    // Step 1: Rule-based classification with scoring
    const scores: Record<string, { score: number; matches: string[] }> = {};

    for (const [docKey, docInfo] of Object.entries(this.documentPatterns)) {
      scores[docKey] = { score: 0, matches: [] };

      // Check keywords
      for (const keyword of docInfo.keywords) {
        if (textLower.includes(keyword.toLowerCase())) {
          scores[docKey].score += 10;
          scores[docKey].matches.push(`keyword: ${keyword}`);
        }
      }

      // Check patterns
      for (const pattern of docInfo.patterns) {
        if (pattern.test(extractedText)) {
          scores[docKey].score += 20;
          scores[docKey].matches.push(`pattern: ${pattern.source}`);
        }
      }
    }

    // Find best match
    let bestMatch = { key: '', score: 0, matches: [] as string[] };
    for (const [key, value] of Object.entries(scores)) {
      if (value.score > bestMatch.score) {
        bestMatch = { key, score: value.score, matches: value.matches };
      }
    }

    // Calculate confidence
    const maxPossibleScore = 50; // 10 for keyword + 20 * 2 for patterns
    let confidence = Math.min(bestMatch.score / maxPossibleScore, 1);

    // If confidence is low, use LLM for final classification
    if (confidence < this.CONFIDENCE_THRESHOLD && bestMatch.score > 0) {
      logger.info(`${this.name}: Using LLM for low-confidence classification`);
      const llmResult = await this.classifyWithLLM(extractedText);
      if (llmResult.confidence > confidence) {
        return llmResult;
      }
    }

    // No match found
    if (bestMatch.score === 0) {
      logger.info(`${this.name}: No pattern match, using LLM`);
      return await this.classifyWithLLM(extractedText);
    }

    const documentType = this.documentPatterns[bestMatch.key].documentType;
    
    logger.info(`${this.name}: Classification complete`, {
      documentType,
      confidence,
      matches: bestMatch.matches.length
    });

    return {
      documentType,
      confidence,
      matchedPatterns: bestMatch.matches,
      requiresUserConfirmation: confidence < this.CONFIDENCE_THRESHOLD
    };
  }

  /**
   * Use LLM for document classification when rule-based fails
   */
  private async classifyWithLLM(extractedText: string): Promise<DocumentClassificationResult> {
    const documentTypes = Object.values(DocumentType).join(', ');
    
    const prompt = `Analyze this extracted text from a document and classify it.

EXTRACTED TEXT (first 1500 chars):
${extractedText.substring(0, 1500)}

POSSIBLE DOCUMENT TYPES:
${documentTypes}

Respond in JSON format:
{
  "documentType": "exact type from list above",
  "confidence": 0.0 to 1.0,
  "reasoning": "brief explanation"
}

If you cannot identify the document, use "Unknown Document" with low confidence.`;

    try {
      const response = await llmProvider.generateJSON<{
        documentType: string;
        confidence: number;
        reasoning: string;
      }>(prompt, 'You are a document classification expert. Classify Indian business and identity documents accurately.', {
        temperature: 0.2,
        max_tokens: 300
      });

      const matchedType = Object.values(DocumentType).find(
        dt => dt.toLowerCase() === response.documentType.toLowerCase()
      ) || DocumentType.UNKNOWN;

      return {
        documentType: matchedType,
        confidence: response.confidence,
        matchedPatterns: [`LLM: ${response.reasoning}`],
        requiresUserConfirmation: response.confidence < this.CONFIDENCE_THRESHOLD
      };

    } catch (error: any) {
      logger.error(`${this.name}: LLM classification failed`, { error: error.message });
      return {
        documentType: DocumentType.UNKNOWN,
        confidence: 0,
        matchedPatterns: [],
        requiresUserConfirmation: true
      };
    }
  }

  /**
   * Validate if extracted text matches the claimed document type
   */
  async validateDocumentType(
    extractedText: string,
    claimedType: DocumentType
  ): Promise<{ isValid: boolean; confidence: number; message: string }> {
    const classification = await this.classify(extractedText);

    if (classification.documentType === claimedType) {
      return {
        isValid: true,
        confidence: classification.confidence,
        message: `Document verified as ${claimedType}`
      };
    }

    return {
      isValid: false,
      confidence: classification.confidence,
      message: `Document appears to be ${classification.documentType}, not ${claimedType}`
    };
  }
}

export default new DocumentClassifierAgent();
