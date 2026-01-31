import axios from 'axios';
import { translate } from '@vitalets/google-translate-api';
import logger from '../utils/logger';
import llmProvider from '../utils/llmProvider';

// Supported Indian languages + English
export const SUPPORTED_LANGUAGES = {
  en: 'English',
  hi: 'Hindi',
  bn: 'Bengali',
  ta: 'Tamil',
  te: 'Telugu',
  mr: 'Marathi',
  gu: 'Gujarati',
  kn: 'Kannada',
  ml: 'Malayalam',
  pa: 'Punjabi',
} as const;

export type LanguageCode = keyof typeof SUPPORTED_LANGUAGES;

// Translation cache to reduce API calls
const translationCache = new Map<string, Map<string, string>>();

// Flag to use free API vs Google Cloud API
const USE_FREE_API = !process.env.GOOGLE_TRANSLATE_API_KEY;

// Rate limiting state
let lastRequestTime = 0;
const MIN_REQUEST_INTERVAL = 500; // Minimum 500ms between requests
let consecutiveErrors = 0;
const MAX_CONSECUTIVE_ERRORS = 3;

// Helper function for delay
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// Generate cache key
function getCacheKey(text: string, targetLang: string): string {
  return `${targetLang}:${text.substring(0, 100)}`;
}

// Get from cache
function getFromCache(text: string, targetLang: string): string | null {
  const langCache = translationCache.get(targetLang);
  if (langCache) {
    const cached = langCache.get(getCacheKey(text, targetLang));
    if (cached) {
      logger.debug(`Translation cache hit for ${targetLang}`);
      return cached;
    }
  }
  return null;
}

// Set to cache
function setToCache(text: string, targetLang: string, translation: string): void {
  if (!translationCache.has(targetLang)) {
    translationCache.set(targetLang, new Map());
  }
  const langCache = translationCache.get(targetLang)!;
  
  // Limit cache size per language
  if (langCache.size > 1000) {
    const firstKey = langCache.keys().next().value;
    if (firstKey) langCache.delete(firstKey);
  }
  
  langCache.set(getCacheKey(text, targetLang), translation);
}

// Patterns to preserve (don't translate)
const PRESERVE_PATTERNS = [
  /\b[A-Z]{2,}\d+\b/g,           // IDs like GST123, PAN456
  /\b\d{2}[A-Z]{5}\d{4}[A-Z]\d[A-Z\d][A-Z]\b/g, // GSTIN format
  /\b[A-Z]{5}\d{4}[A-Z]\b/g,     // PAN format
  /\b\d{12}\b/g,                  // Aadhaar format
  /\bhttps?:\/\/[^\s]+/g,        // URLs
  /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g, // Emails
];

// Extract and preserve patterns
function extractPreservables(text: string): { cleanText: string; preservables: Map<string, string> } {
  const preservables = new Map<string, string>();
  let cleanText = text;
  let index = 0;

  for (const pattern of PRESERVE_PATTERNS) {
    cleanText = cleanText.replace(pattern, (match) => {
      const placeholder = `__PRESERVE_${index}__`;
      preservables.set(placeholder, match);
      index++;
      return placeholder;
    });
  }

  return { cleanText, preservables };
}

// Restore preserved patterns
function restorePreservables(text: string, preservables: Map<string, string>): string {
  let restored = text;
  preservables.forEach((original, placeholder) => {
    restored = restored.replace(placeholder, original);
  });
  return restored;
}

interface TranslationResult {
  translatedText: string;
  detectedSourceLanguage?: string;
}

interface BatchTranslationResult {
  translations: TranslationResult[];
}

/**
 * Translate using LLM as fallback when Google API is rate limited
 */
async function translateWithLLM(
  text: string,
  targetLang: string,
  sourceLang: string = 'en'
): Promise<TranslationResult> {
  try {
    const langNames: Record<string, string> = {
      en: 'English', hi: 'Hindi', bn: 'Bengali', ta: 'Tamil',
      te: 'Telugu', mr: 'Marathi', gu: 'Gujarati', kn: 'Kannada',
      ml: 'Malayalam', pa: 'Punjabi'
    };

    const targetLangName = langNames[targetLang] || targetLang;
    const sourceLangName = langNames[sourceLang] || sourceLang;

    const prompt = `Translate the following text from ${sourceLangName} to ${targetLangName}. 
Only provide the translation, nothing else. Do not add any explanations or notes.

Text to translate:
${text}`;

    const response = await llmProvider.generateText(prompt, 
      'You are a professional translator. Translate accurately while preserving the original meaning and tone.', 
      { temperature: 0.3, max_tokens: 1000 }
    );

    const translatedText = response.content.trim();
    logger.debug(`[LLM] Translated to ${targetLang}: "${text.substring(0, 30)}..." -> "${translatedText.substring(0, 30)}..."`);

    return {
      translatedText,
      detectedSourceLanguage: sourceLang,
    };
  } catch (error: any) {
    logger.error('LLM translation error:', error.message);
    return { translatedText: text };
  }
}

/**
 * Translate using free @vitalets/google-translate-api library with rate limiting
 */
async function translateWithFreeAPI(
  text: string,
  targetLang: string,
  sourceLang?: string
): Promise<TranslationResult> {
  try {
    // Rate limiting - wait if needed
    const now = Date.now();
    const timeSinceLastRequest = now - lastRequestTime;
    if (timeSinceLastRequest < MIN_REQUEST_INTERVAL) {
      await delay(MIN_REQUEST_INTERVAL - timeSinceLastRequest);
    }
    lastRequestTime = Date.now();

    // If we've had too many consecutive errors, use LLM fallback
    if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
      logger.warn('Too many translation API errors, using LLM fallback');
      const result = await translateWithLLM(text, targetLang, sourceLang || 'en');
      // Reset error count after successful LLM translation
      if (result.translatedText !== text) {
        consecutiveErrors = Math.max(0, consecutiveErrors - 1);
      }
      return result;
    }

    const { cleanText, preservables } = extractPreservables(text);
    
    const result = await translate(cleanText, {
      from: sourceLang || 'en',
      to: targetLang,
    });

    const finalText = restorePreservables(result.text, preservables);
    
    // Reset error counter on success
    consecutiveErrors = 0;
    
    logger.debug(`[Free API] Translated to ${targetLang}: "${text.substring(0, 30)}..." -> "${finalText.substring(0, 30)}..."`);
    
    return {
      translatedText: finalText,
      detectedSourceLanguage: result.raw?.src,
    };
  } catch (error: any) {
    const errorMessage = typeof error.message === 'string' ? error.message : String(error);
    
    // Check if it's a rate limit error
    if (errorMessage.includes('Too Many Requests') || errorMessage.includes('429') || error.code === 'ECONNRESET') {
      consecutiveErrors++;
      logger.warn(`Translation API rate limited (error ${consecutiveErrors}/${MAX_CONSECUTIVE_ERRORS}), using LLM fallback`);
      
      // Wait before LLM fallback
      await delay(1000);
      return translateWithLLM(text, targetLang, sourceLang || 'en');
    }
    
    logger.error('Free translation API error:', errorMessage.substring(0, 100));
    consecutiveErrors++;
    
    // Try LLM as fallback
    return translateWithLLM(text, targetLang, sourceLang || 'en');
  }
}

/**
 * Translate using Google Cloud Translation API (requires API key)
 */
async function translateWithGoogleCloud(
  text: string,
  targetLang: string,
  sourceLang?: string,
  apiKey?: string
): Promise<TranslationResult> {
  if (!apiKey) {
    return { translatedText: text };
  }

  try {
    const { cleanText, preservables } = extractPreservables(text);

    const response = await axios.post(
      `https://translation.googleapis.com/language/translate/v2`,
      null,
      {
        params: {
          key: apiKey,
          q: cleanText,
          target: targetLang,
          ...(sourceLang && sourceLang !== 'en' ? { source: sourceLang } : { source: 'en' }),
          format: 'text',
        },
      }
    );

    const translatedText = response.data.data.translations[0].translatedText;
    const detectedSourceLanguage = response.data.data.translations[0].detectedSourceLanguage;

    const finalText = restorePreservables(translatedText, preservables);

    logger.debug(`[Google Cloud] Translated to ${targetLang}: "${text.substring(0, 30)}..." -> "${finalText.substring(0, 30)}..."`);

    return {
      translatedText: finalText,
      detectedSourceLanguage,
    };
  } catch (error: any) {
    logger.error('Google Cloud Translation API error:', error.response?.data || error.message);
    return { translatedText: text };
  }
}

/**
 * Translate text to target language
 */
export async function translateText(
  text: string,
  targetLang: LanguageCode,
  sourceLang?: LanguageCode
): Promise<TranslationResult> {
  // If target is English or same as source, return as-is
  if (targetLang === 'en' || targetLang === sourceLang) {
    return { translatedText: text };
  }

  // Check cache first
  const cached = getFromCache(text, targetLang);
  if (cached) {
    return { translatedText: cached };
  }

  let result: TranslationResult;

  if (USE_FREE_API) {
    // Use free API (no API key required)
    result = await translateWithFreeAPI(text, targetLang, sourceLang);
  } else {
    // Use Google Cloud API
    const apiKey = process.env.GOOGLE_TRANSLATE_API_KEY;
    result = await translateWithGoogleCloud(text, targetLang, sourceLang, apiKey);
  }

  // Cache successful translations
  if (result.translatedText !== text) {
    setToCache(text, targetLang, result.translatedText);
  }

  return result;
}

/**
 * Translate text from user's language to English (for backend processing)
 */
export async function translateToEnglish(
  text: string,
  sourceLang: LanguageCode
): Promise<TranslationResult> {
  if (sourceLang === 'en') {
    return { translatedText: text };
  }

  if (USE_FREE_API) {
    return translateWithFreeAPI(text, 'en', sourceLang);
  }

  const apiKey = process.env.GOOGLE_TRANSLATE_API_KEY;
  return translateWithGoogleCloud(text, 'en', sourceLang, apiKey);
}

/**
 * Batch translate multiple texts
 */
export async function batchTranslate(
  texts: string[],
  targetLang: LanguageCode,
  sourceLang: LanguageCode = 'en'
): Promise<BatchTranslationResult> {
  if (targetLang === 'en' || targetLang === sourceLang || texts.length === 0) {
    return {
      translations: texts.map(text => ({ translatedText: text })),
    };
  }

  // Check cache for each text
  const results: (TranslationResult | null)[] = texts.map(text => {
    const cached = getFromCache(text, targetLang);
    return cached ? { translatedText: cached } : null;
  });

  // Find texts that need translation
  const textsToTranslate: { index: number; text: string }[] = [];
  texts.forEach((text, index) => {
    if (!results[index]) {
      textsToTranslate.push({ index, text });
    }
  });

  if (textsToTranslate.length === 0) {
    return { translations: results as TranslationResult[] };
  }

  // Translate each text (free API doesn't support batch, so we do it sequentially)
  // For better performance with Google Cloud API, batch requests could be used
  try {
    for (const item of textsToTranslate) {
      const result = USE_FREE_API
        ? await translateWithFreeAPI(item.text, targetLang, sourceLang)
        : await translateWithGoogleCloud(item.text, targetLang, sourceLang, process.env.GOOGLE_TRANSLATE_API_KEY);
      
      results[item.index] = result;
      
      // Cache the result
      if (result.translatedText !== item.text) {
        setToCache(item.text, targetLang, result.translatedText);
      }
    }

    return { translations: results as TranslationResult[] };
  } catch (error: any) {
    logger.error('Batch translation error:', error.message);
    // Return original texts for untranslated items
    return {
      translations: results.map((r, i) => r || { translatedText: texts[i] }),
    };
  }
}

/**
 * Detect the language of input text
 */
export async function detectLanguage(text: string): Promise<LanguageCode> {
  if (USE_FREE_API) {
    try {
      const result = await translate(text, { to: 'en' });
      const detectedLang = result.raw?.src as string || 'en';
      return (detectedLang in SUPPORTED_LANGUAGES ? detectedLang : 'en') as LanguageCode;
    } catch {
      return 'en';
    }
  }

  const apiKey = process.env.GOOGLE_TRANSLATE_API_KEY;
  if (!apiKey) {
    return 'en';
  }

  try {
    const response = await axios.post(
      `https://translation.googleapis.com/language/translate/v2/detect`,
      null,
      {
        params: {
          key: apiKey,
          q: text,
        },
      }
    );

    const detectedLang = response.data.data.detections[0][0].language as string;
    
    // Return detected language if supported, otherwise default to English
    if (detectedLang in SUPPORTED_LANGUAGES) {
      return detectedLang as LanguageCode;
    }
    
    return 'en';
  } catch (error: any) {
    logger.error('Language detection error:', error.response?.data || error.message);
    return 'en';
  }
}

/**
 * Clear translation cache (useful for testing or memory management)
 */
export function clearTranslationCache(): void {
  translationCache.clear();
  logger.info('Translation cache cleared');
}

export default {
  translateText,
  translateToEnglish,
  batchTranslate,
  detectLanguage,
  clearTranslationCache,
  SUPPORTED_LANGUAGES,
};
