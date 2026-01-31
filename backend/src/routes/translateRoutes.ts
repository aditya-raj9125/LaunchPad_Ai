import { Router, Request, Response } from 'express';
import {
  translateText,
  translateToEnglish,
  batchTranslate,
  detectLanguage,
  SUPPORTED_LANGUAGES,
  LanguageCode,
} from '../services/translationService';
import logger from '../utils/logger';

const router = Router();

/**
 * GET /api/translate/languages
 * Get list of supported languages
 */
router.get('/languages', (_req: Request, res: Response) => {
  const languages = Object.entries(SUPPORTED_LANGUAGES).map(([code, label]) => ({
    code,
    label,
  }));
  
  res.json({
    success: true,
    data: languages,
  });
});

/**
 * POST /api/translate
 * Translate text to target language
 * Body: { text: string, targetLang: string, sourceLang?: string }
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const { text, targetLang, sourceLang } = req.body;

    if (!text || typeof text !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Text is required and must be a string',
      });
    }

    if (!targetLang || !(targetLang in SUPPORTED_LANGUAGES)) {
      return res.status(400).json({
        success: false,
        error: `Invalid target language. Supported: ${Object.keys(SUPPORTED_LANGUAGES).join(', ')}`,
      });
    }

    const result = await translateText(
      text,
      targetLang as LanguageCode,
      sourceLang as LanguageCode | undefined
    );

    res.json({
      success: true,
      data: {
        originalText: text,
        translatedText: result.translatedText,
        targetLang,
        sourceLang: result.detectedSourceLanguage || sourceLang || 'en',
      },
    });
  } catch (error: any) {
    logger.error('Translation endpoint error:', error);
    res.status(500).json({
      success: false,
      error: 'Translation failed',
    });
  }
});

/**
 * POST /api/translate/to-english
 * Translate user input to English for backend processing
 * Body: { text: string, sourceLang: string }
 */
router.post('/to-english', async (req: Request, res: Response) => {
  try {
    const { text, sourceLang } = req.body;

    if (!text || typeof text !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Text is required',
      });
    }

    const langCode = sourceLang && sourceLang in SUPPORTED_LANGUAGES 
      ? sourceLang as LanguageCode 
      : 'en';

    const result = await translateToEnglish(text, langCode);

    res.json({
      success: true,
      data: {
        originalText: text,
        translatedText: result.translatedText,
        sourceLang: langCode,
        targetLang: 'en',
      },
    });
  } catch (error: any) {
    logger.error('Translate to English error:', error);
    res.status(500).json({
      success: false,
      error: 'Translation failed',
    });
  }
});

/**
 * POST /api/translate/batch
 * Batch translate multiple texts
 * Body: { texts: string[], targetLang: string, sourceLang?: string }
 */
router.post('/batch', async (req: Request, res: Response) => {
  try {
    const { texts, targetLang, sourceLang = 'en' } = req.body;

    if (!texts || !Array.isArray(texts) || texts.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Texts array is required',
      });
    }

    if (texts.length > 100) {
      return res.status(400).json({
        success: false,
        error: 'Maximum 100 texts per batch',
      });
    }

    if (!targetLang || !(targetLang in SUPPORTED_LANGUAGES)) {
      return res.status(400).json({
        success: false,
        error: `Invalid target language. Supported: ${Object.keys(SUPPORTED_LANGUAGES).join(', ')}`,
      });
    }

    const result = await batchTranslate(
      texts,
      targetLang as LanguageCode,
      sourceLang as LanguageCode
    );

    res.json({
      success: true,
      data: {
        translations: result.translations.map((t, i) => ({
          original: texts[i],
          translated: t.translatedText,
        })),
        targetLang,
        sourceLang,
      },
    });
  } catch (error: any) {
    logger.error('Batch translation error:', error);
    res.status(500).json({
      success: false,
      error: 'Batch translation failed',
    });
  }
});

/**
 * POST /api/translate/detect
 * Detect the language of input text
 * Body: { text: string }
 */
router.post('/detect', async (req: Request, res: Response) => {
  try {
    const { text } = req.body;

    if (!text || typeof text !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Text is required',
      });
    }

    const detectedLang = await detectLanguage(text);

    res.json({
      success: true,
      data: {
        text: text.substring(0, 100),
        detectedLanguage: detectedLang,
        languageLabel: SUPPORTED_LANGUAGES[detectedLang],
      },
    });
  } catch (error: any) {
    logger.error('Language detection error:', error);
    res.status(500).json({
      success: false,
      error: 'Language detection failed',
    });
  }
});

export default router;
