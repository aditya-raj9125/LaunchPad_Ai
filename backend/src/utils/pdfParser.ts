import pdfParse from 'pdf-parse';
import * as fs from 'fs';
import logger from './logger';
import { OCRExtractionResult } from '../types';

/**
 * PDF Parser Utility
 * Extracts text from PDF files using pdf-parse
 */
class PDFParser {
  /**
   * Extract text from a PDF file
   */
  async extractText(filePath: string): Promise<OCRExtractionResult> {
    const startTime = Date.now();
    
    try {
      logger.info('Starting PDF text extraction', { filePath });
      
      // Read the PDF file
      const dataBuffer = fs.readFileSync(filePath);
      
      // Parse the PDF
      const data = await pdfParse(dataBuffer);
      
      const processingTime = Date.now() - startTime;
      
      logger.info('PDF extraction completed', {
        pages: data.numpages,
        textLength: data.text.length,
        processingTime
      });
      
      return {
        rawText: data.text.trim(),
        confidence: 1.0, // PDF text extraction is deterministic
        pages: data.numpages,
        processingTime
      };
      
    } catch (error: any) {
      logger.error('PDF extraction failed', { error: error.message, filePath });
      
      return {
        rawText: '',
        confidence: 0,
        pages: 0,
        processingTime: Date.now() - startTime,
        error: error.message
      };
    }
  }

  /**
   * Extract text from PDF buffer
   */
  async extractTextFromBuffer(buffer: Buffer): Promise<OCRExtractionResult> {
    const startTime = Date.now();
    
    try {
      logger.info('Starting PDF buffer extraction');
      
      const data = await pdfParse(buffer);
      
      const processingTime = Date.now() - startTime;
      
      return {
        rawText: data.text.trim(),
        confidence: 1.0,
        pages: data.numpages,
        processingTime
      };
      
    } catch (error: any) {
      logger.error('PDF buffer extraction failed', { error: error.message });
      
      return {
        rawText: '',
        confidence: 0,
        pages: 0,
        processingTime: Date.now() - startTime,
        error: error.message
      };
    }
  }

  /**
   * Check if a file is a valid PDF
   */
  isPDF(mimeType: string, fileName: string): boolean {
    return (
      mimeType === 'application/pdf' ||
      fileName.toLowerCase().endsWith('.pdf')
    );
  }
}

export default new PDFParser();
