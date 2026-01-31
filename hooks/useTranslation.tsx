'use client';

import { useState, useCallback, useEffect, createContext, useContext, ReactNode } from 'react';

// Supported languages with their codes and labels
export const SUPPORTED_LANGUAGES = {
  en: { code: 'en', label: 'English', nativeLabel: 'English', flag: '🇬🇧' },
  hi: { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', flag: '🇮🇳' },
  bn: { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা', flag: '🇮🇳' },
  ta: { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்', flag: '🇮🇳' },
  te: { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు', flag: '🇮🇳' },
  mr: { code: 'mr', label: 'Marathi', nativeLabel: 'मराठी', flag: '🇮🇳' },
  gu: { code: 'gu', label: 'Gujarati', nativeLabel: 'ગુજરાતી', flag: '🇮🇳' },
  kn: { code: 'kn', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', flag: '🇮🇳' },
  ml: { code: 'ml', label: 'Malayalam', nativeLabel: 'മലയാളം', flag: '🇮🇳' },
  pa: { code: 'pa', label: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ', flag: '🇮🇳' },
} as const;

export type LanguageCode = keyof typeof SUPPORTED_LANGUAGES;

export interface LanguageInfo {
  code: LanguageCode;
  label: string;
  nativeLabel: string;
  flag: string;
}

// Speech recognition language codes (BCP-47)
export const SPEECH_LANG_CODES: Record<LanguageCode, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  bn: 'bn-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  mr: 'mr-IN',
  gu: 'gu-IN',
  kn: 'kn-IN',
  ml: 'ml-IN',
  pa: 'pa-IN',
};

// Translation cache
const translationCache = new Map<string, Map<string, string>>();

function getCacheKey(text: string): string {
  return text.substring(0, 200);
}

function getFromCache(text: string, targetLang: LanguageCode): string | null {
  const langCache = translationCache.get(targetLang);
  if (langCache) {
    return langCache.get(getCacheKey(text)) || null;
  }
  return null;
}

function setToCache(text: string, targetLang: LanguageCode, translation: string): void {
  if (!translationCache.has(targetLang)) {
    translationCache.set(targetLang, new Map());
  }
  const langCache = translationCache.get(targetLang)!;
  
  // Limit cache size
  if (langCache.size > 500) {
    const firstKey = langCache.keys().next().value;
    if (firstKey) langCache.delete(firstKey);
  }
  
  langCache.set(getCacheKey(text), translation);
}

interface TranslationContextType {
  language: LanguageCode;
  languageInfo: LanguageInfo;
  setLanguage: (lang: LanguageCode) => void;
  translate: (text: string, targetLang?: LanguageCode) => Promise<string>;
  translateToEnglish: (text: string) => Promise<string>;
  batchTranslate: (texts: string[], targetLang?: LanguageCode) => Promise<string[]>;
  t: (key: string) => string;
  isTranslating: boolean;
  speechLangCode: string;
}

const TranslationContext = createContext<TranslationContextType | null>(null);

interface TranslationProviderProps {
  children: ReactNode;
  defaultLanguage?: LanguageCode;
}

export function TranslationProvider({ children, defaultLanguage = 'en' }: TranslationProviderProps) {
  const [language, setLanguageState] = useState<LanguageCode>(defaultLanguage);
  const [isTranslating, setIsTranslating] = useState(false);

  // Load saved language preference
  useEffect(() => {
    const saved = localStorage.getItem('preferredLanguage');
    if (saved && saved in SUPPORTED_LANGUAGES) {
      setLanguageState(saved as LanguageCode);
    }
  }, []);

  // Save language preference
  const setLanguage = useCallback((lang: LanguageCode) => {
    setLanguageState(lang);
    localStorage.setItem('preferredLanguage', lang);
  }, []);

  // Get current language info
  const languageInfo = SUPPORTED_LANGUAGES[language];

  // Get speech recognition language code
  const speechLangCode = SPEECH_LANG_CODES[language];

  // Translate text to target language (default: current language)
  const translate = useCallback(async (text: string, targetLang?: LanguageCode): Promise<string> => {
    const target = targetLang || language;
    
    // If English or same language, return as-is
    if (target === 'en' || !text.trim()) {
      return text;
    }

    // Check cache
    const cached = getFromCache(text, target);
    if (cached) {
      return cached;
    }

    setIsTranslating(true);
    try {
      const response = await fetch('http://localhost:5000/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          targetLang: target,
          sourceLang: 'en',
        }),
      });

      if (response.ok) {
        const data = await response.json();
        const translated = data.data?.translatedText || text;
        setToCache(text, target, translated);
        return translated;
      }
    } catch (error) {
      console.error('Translation error:', error);
    } finally {
      setIsTranslating(false);
    }

    return text;
  }, [language]);

  // Translate user input to English for backend
  const translateToEnglish = useCallback(async (text: string): Promise<string> => {
    if (language === 'en' || !text.trim()) {
      return text;
    }

    setIsTranslating(true);
    try {
      const response = await fetch('http://localhost:5000/api/translate/to-english', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          sourceLang: language,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        return data.data?.translatedText || text;
      }
    } catch (error) {
      console.error('Translation to English error:', error);
    } finally {
      setIsTranslating(false);
    }

    return text;
  }, [language]);

  // Batch translate multiple texts
  const batchTranslate = useCallback(async (texts: string[], targetLang?: LanguageCode): Promise<string[]> => {
    const target = targetLang || language;
    
    if (target === 'en' || texts.length === 0) {
      return texts;
    }

    // Check cache for each text
    const results: (string | null)[] = texts.map(text => getFromCache(text, target));
    const textsToTranslate: { index: number; text: string }[] = [];
    
    texts.forEach((text, index) => {
      if (!results[index]) {
        textsToTranslate.push({ index, text });
      }
    });

    if (textsToTranslate.length === 0) {
      return results as string[];
    }

    setIsTranslating(true);
    try {
      const response = await fetch('http://localhost:5000/api/translate/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          texts: textsToTranslate.map(t => t.text),
          targetLang: target,
          sourceLang: 'en',
        }),
      });

      if (response.ok) {
        const data = await response.json();
        const translations = data.data?.translations || [];
        
        textsToTranslate.forEach((item, i) => {
          const translated = translations[i]?.translated || item.text;
          results[item.index] = translated;
          setToCache(item.text, target, translated);
        });
      }
    } catch (error) {
      console.error('Batch translation error:', error);
      // Fill remaining with original texts
      textsToTranslate.forEach(item => {
        if (!results[item.index]) {
          results[item.index] = item.text;
        }
      });
    } finally {
      setIsTranslating(false);
    }

    return results as string[];
  }, [language]);

  // Get translated UI string
  const t = useCallback((key: string): string => {
    // Import from translations file
    const translations = require('./translations').default;
    const langTranslations = translations[language] || translations.en;
    return langTranslations[key] || translations.en[key] || key;
  }, [language]);

  const value: TranslationContextType = {
    language,
    languageInfo,
    setLanguage,
    translate,
    translateToEnglish,
    batchTranslate,
    t,
    isTranslating,
    speechLangCode,
  };

  return (
    <TranslationContext.Provider value={value}>
      {children}
    </TranslationContext.Provider>
  );
}

export function useTranslation(): TranslationContextType {
  const context = useContext(TranslationContext);
  if (!context) {
    throw new Error('useTranslation must be used within a TranslationProvider');
  }
  return context;
}

// Hook for translating a single message with loading state
export function useTranslatedText(text: string, enabled: boolean = true) {
  const [translatedText, setTranslatedText] = useState(text);
  const [isLoading, setIsLoading] = useState(false);
  const { translate, language } = useTranslation();

  useEffect(() => {
    if (!enabled || language === 'en') {
      setTranslatedText(text);
      return;
    }

    let cancelled = false;
    setIsLoading(true);

    translate(text).then(result => {
      if (!cancelled) {
        setTranslatedText(result);
        setIsLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [text, language, enabled, translate]);

  return { translatedText, isLoading };
}

export default useTranslation;
