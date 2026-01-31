import Tesseract from 'tesseract.js';
import * as fs from 'fs';
import * as path from 'path';
import logger from './logger';
import { OCRExtractionResult } from '../types';

/**
 * OCR Processor Utility
 * Extracts text from images using Tesseract.js
 * Supports English and Hindi for Indian documents
 */
class OCRProcessor {
  private readonly supportedLanguages = 'eng+hin'; // English + Hindi
  private readonly supportedFormats = ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp'];
  
  /**
   * Extract text from an image file using OCR
   */
  async extractText(filePath: string): Promise<OCRExtractionResult> {
    const startTime = Date.now();
    
    try {
      logger.info('Starting OCR text extraction', { filePath });
      
      // Verify file exists
      if (!fs.existsSync(filePath)) {
        throw new Error(`File not found: ${filePath}`);
      }
      
      // Run Tesseract OCR
      const result = await Tesseract.recognize(
        filePath,
        this.supportedLanguages,
        {
          logger: (info) => {
            if (info.status === 'recognizing text') {
              logger.debug('OCR progress', { progress: Math.round(info.progress * 100) });
            }
          }
        }
      );
      
      const processingTime = Date.now() - startTime;
      
      logger.info('OCR extraction completed', {
        textLength: result.data.text.length,
        confidence: result.data.confidence,
        processingTime
      });
      
      return {
        rawText: result.data.text.trim(),
        confidence: result.data.confidence / 100, // Convert to 0-1 scale
        pages: 1,
        language: this.supportedLanguages,
        processingTime
      };
      
    } catch (error: any) {
      logger.error('OCR extraction failed', { error: error.message, filePath });
      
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
   * Extract text from an image buffer
   */
  async extractTextFromBuffer(buffer: Buffer, mimeType: string): Promise<OCRExtractionResult> {
    const startTime = Date.now();
    
    try {
      logger.info('Starting OCR buffer extraction');
      
      // Convert buffer to base64 data URL
      const base64 = buffer.toString('base64');
      const dataUrl = `data:${mimeType};base64,${base64}`;
      
      const result = await Tesseract.recognize(
        dataUrl,
        this.supportedLanguages
      );
      
      const processingTime = Date.now() - startTime;
      
      return {
        rawText: result.data.text.trim(),
        confidence: result.data.confidence / 100,
        pages: 1,
        language: this.supportedLanguages,
        processingTime
      };
      
    } catch (error: any) {
      logger.error('OCR buffer extraction failed', { error: error.message });
      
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
   * Check if a file is a supported image format
   */
  isImage(mimeType: string, fileName: string): boolean {
    const extension = path.extname(fileName).toLowerCase();
    const imageMimeTypes = [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/gif',
      'image/bmp',
      'image/webp'
    ];
    
    return (
      imageMimeTypes.includes(mimeType) ||
      this.supportedFormats.includes(extension)
    );
  }

  /**
   * Get supported file extensions
   */
  getSupportedFormats(): string[] {
    return [...this.supportedFormats];
  }
}

export default new OCRProcessor();
