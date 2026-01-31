import logger from '../utils/logger';
import ocrProcessor from '../utils/ocrProcessor';
import pdfParser from '../utils/pdfParser';
import { OCRExtractionResult } from '../types';
import * as fs from 'fs';

/**
 * OCR Extraction Agent
 * Responsible for extracting text from uploaded documents (PDFs and images)
 */
class OCRExtractionAgent {
  private readonly name = 'OCR Extraction Agent';

  /**
   * Extract text from a document file
   * Automatically detects file type and uses appropriate extraction method
   */
  async extractText(
    filePath: string,
    mimeType: string,
    fileName: string
  ): Promise<OCRExtractionResult> {
    logger.info(`${this.name}: Starting text extraction`, { fileName, mimeType });

    try {
      // Determine extraction method based on file type
      if (pdfParser.isPDF(mimeType, fileName)) {
        logger.info(`${this.name}: Using PDF parser`);
        return await pdfParser.extractText(filePath);
      }
      
      if (ocrProcessor.isImage(mimeType, fileName)) {
        logger.info(`${this.name}: Using OCR for image`);
        return await ocrProcessor.extractText(filePath);
      }

      // Unsupported file type
      logger.warn(`${this.name}: Unsupported file type`, { mimeType, fileName });
      return {
        rawText: '',
        confidence: 0,
        pages: 0,
        error: `Unsupported file type: ${mimeType}. Supported types: PDF, JPG, JPEG, PNG`
      };

    } catch (error: any) {
      logger.error(`${this.name}: Extraction failed`, { error: error.message });
      return {
        rawText: '',
        confidence: 0,
        pages: 0,
        error: error.message
      };
    }
  }

  /**
   * Extract text from a buffer
   */
  async extractTextFromBuffer(
    buffer: Buffer,
    mimeType: string,
    fileName: string
  ): Promise<OCRExtractionResult> {
    logger.info(`${this.name}: Starting buffer extraction`, { fileName, mimeType });

    try {
      if (mimeType === 'application/pdf' || fileName.toLowerCase().endsWith('.pdf')) {
        return await pdfParser.extractTextFromBuffer(buffer);
      }

      if (ocrProcessor.isImage(mimeType, fileName)) {
        return await ocrProcessor.extractTextFromBuffer(buffer, mimeType);
      }

      return {
        rawText: '',
        confidence: 0,
        pages: 0,
        error: `Unsupported file type: ${mimeType}`
      };

    } catch (error: any) {
      logger.error(`${this.name}: Buffer extraction failed`, { error: error.message });
      return {
        rawText: '',
        confidence: 0,
        pages: 0,
        error: error.message
      };
    }
  }

  /**
   * Validate extraction result quality
   */
  validateExtraction(result: OCRExtractionResult): {
    isValid: boolean;
    quality: 'high' | 'medium' | 'low' | 'failed';
    message: string;
  } {
    if (result.error) {
      return {
        isValid: false,
        quality: 'failed',
        message: `Extraction failed: ${result.error}`
      };
    }

    if (!result.rawText || result.rawText.length < 10) {
      return {
        isValid: false,
        quality: 'failed',
        message: 'No text could be extracted from the document. Please upload a clearer image or PDF with selectable text.'
      };
    }

    if (result.confidence >= 0.8) {
      return {
        isValid: true,
        quality: 'high',
        message: 'Text extracted with high confidence'
      };
    }

    if (result.confidence >= 0.5) {
      return {
        isValid: true,
        quality: 'medium',
        message: 'Text extracted with moderate confidence. Some information may be inaccurate.'
      };
    }

    return {
      isValid: true,
      quality: 'low',
      message: 'Text extracted with low confidence. Please verify the extracted information.'
    };
  }
}

export default new OCRExtractionAgent();
