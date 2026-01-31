'use client';

import { useState, useRef, useCallback, useEffect } from 'react';

// Type definitions for Web Speech API
interface SpeechRecognitionEvent extends Event {
  results: SpeechRecognitionResultList;
  resultIndex: number;
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionResultList {
  length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  onspeechend: (() => void) | null;
  onnomatch: (() => void) | null;
  onaudiostart: (() => void) | null;
  onaudioend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

declare global {
  interface Window {
    SpeechRecognition: new () => SpeechRecognition;
    webkitSpeechRecognition: new () => SpeechRecognition;
  }
}

// Extended language codes for all Indian languages (BCP-47 format)
export type VoiceLanguage = 
  | 'en-IN' | 'en-US' 
  | 'hi-IN' 
  | 'bn-IN' 
  | 'ta-IN' 
  | 'te-IN' 
  | 'mr-IN' 
  | 'gu-IN' 
  | 'kn-IN' 
  | 'ml-IN' 
  | 'pa-IN';

interface UseVoiceOptions {
  defaultLanguage?: VoiceLanguage;
  speechLanguage?: string; // Allow external control of speech language
  onTranscript?: (text: string) => void;
  onVoiceModeMessage?: (text: string) => Promise<string>;
  voiceGreeting?: string; // Custom greeting for voice mode
  voiceGoodbye?: string; // Custom goodbye for voice mode
}

interface UseVoiceReturn {
  // State
  isListening: boolean;
  isSpeaking: boolean;
  voiceModeEnabled: boolean;
  currentTranscript: string;
  interimTranscript: string;
  language: VoiceLanguage;
  isSupported: boolean;
  error: string | null;
  
  // Actions
  startMicInput: () => void;
  stopMicInput: () => void;
  startVoiceMode: () => void;
  stopVoiceMode: () => void;
  speak: (text: string, lang?: string) => Promise<void>;
  cancelSpeech: () => void;
  setLanguage: (lang: VoiceLanguage) => void;
  clearError: () => void;
}

export function useVoice({
  defaultLanguage = 'en-IN',
  speechLanguage,
  onTranscript,
  onVoiceModeMessage,
  voiceGreeting = 'Voice mode activated. How can I help you?',
  voiceGoodbye = 'Goodbye! Voice mode ended.',
}: UseVoiceOptions = {}): UseVoiceReturn {
  // State
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceModeEnabled, setVoiceModeEnabled] = useState(false);
  const [currentTranscript, setCurrentTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [language, setLanguageState] = useState<VoiceLanguage>(defaultLanguage);
  const [error, setError] = useState<string | null>(null);
  const [isSupported, setIsSupported] = useState(true);

  // Refs
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const synthRef = useRef<SpeechSynthesis | null>(null);
  const voiceModeRef = useRef(false);
  const isProcessingRef = useRef(false);
  const shouldRestartRef = useRef(false);
  const greetingRef = useRef(voiceGreeting);
  const goodbyeRef = useRef(voiceGoodbye);

  // Update refs when props change
  useEffect(() => {
    greetingRef.current = voiceGreeting;
    goodbyeRef.current = voiceGoodbye;
  }, [voiceGreeting, voiceGoodbye]);

  // Get effective speech language (external override or internal state)
  const effectiveSpeechLang = speechLanguage || language;

  // Update language when speechLanguage prop changes
  useEffect(() => {
    if (speechLanguage && speechLanguage !== language) {
      // Map speech language codes to VoiceLanguage type
      const langMap: Record<string, VoiceLanguage> = {
        'en-IN': 'en-IN',
        'en-US': 'en-US',
        'hi-IN': 'hi-IN',
        'bn-IN': 'bn-IN',
        'ta-IN': 'ta-IN',
        'te-IN': 'te-IN',
        'mr-IN': 'mr-IN',
        'gu-IN': 'gu-IN',
        'kn-IN': 'kn-IN',
        'ml-IN': 'ml-IN',
        'pa-IN': 'pa-IN',
      };
      const mappedLang = langMap[speechLanguage];
      if (mappedLang) {
        setLanguageState(mappedLang);
      }
    }
  }, [speechLanguage, language]);

  // Set language with external update
  const setLanguage = useCallback((lang: VoiceLanguage) => {
    setLanguageState(lang);
  }, []);

  // Check browser support
  useEffect(() => {
    const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognitionAPI) {
      setIsSupported(false);
      setError('Speech recognition is not supported in this browser. Please use Chrome, Edge, or another Chromium-based browser.');
      return;
    }

    if (!window.speechSynthesis) {
      setIsSupported(false);
      setError('Speech synthesis is not supported in this browser.');
      return;
    }

    synthRef.current = window.speechSynthesis;
  }, []);

  // Create recognition instance
  const createRecognition = useCallback(() => {
    const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognitionAPI) return null;

    const recognition = new SpeechRecognitionAPI();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = effectiveSpeechLang;
    recognition.maxAlternatives = 1;

    return recognition;
  }, [effectiveSpeechLang]);

  // Stop current recognition
  const stopRecognition = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch (e) {
        // Ignore errors during abort
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
    setInterimTranscript('');
  }, []);

  // Listen once (for mic input)
  const listen = useCallback((): Promise<string> => {
    return new Promise((resolve, reject) => {
      if (!isSupported) {
        reject(new Error('Speech recognition not supported'));
        return;
      }

      const recognition = createRecognition();
      if (!recognition) {
        reject(new Error('Failed to create speech recognition'));
        return;
      }

      recognitionRef.current = recognition;
      let finalTranscript = '';

      recognition.onstart = () => {
        setIsListening(true);
        setError(null);
        setInterimTranscript('');
      };

      recognition.onresult = (event: SpeechRecognitionEvent) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalTranscript += transcript;
          } else {
            interim += transcript;
          }
        }
        setInterimTranscript(interim);
        if (finalTranscript) {
          setCurrentTranscript(finalTranscript);
        }
      };

      recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
        setIsListening(false);
        recognitionRef.current = null;
        
        switch (event.error) {
          case 'not-allowed':
          case 'permission-denied':
            setError('Microphone permission denied. Please allow microphone access.');
            break;
          case 'no-speech':
            setError('No speech detected. Please try again.');
            break;
          case 'audio-capture':
            setError('No microphone found. Please check your microphone.');
            break;
          case 'network':
            setError('Network error occurred. Please check your connection.');
            break;
          case 'aborted':
            // User aborted, don't show error
            break;
          default:
            setError(`Speech recognition error: ${event.error}`);
        }
        
        reject(new Error(event.error));
      };

      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
        setInterimTranscript('');
        
        if (finalTranscript) {
          resolve(finalTranscript);
        } else {
          // No final transcript but ended normally
          resolve('');
        }
      };

      try {
        recognition.start();
      } catch (e) {
        setError('Failed to start speech recognition');
        reject(e);
      }
    });
  }, [isSupported, createRecognition]);

  // Speak text using TTS
  const speak = useCallback((text: string, lang?: string): Promise<void> => {
    return new Promise((resolve, reject) => {
      if (!synthRef.current) {
        reject(new Error('Speech synthesis not available'));
        return;
      }

      // Cancel any ongoing speech
      synthRef.current.cancel();

      // Clean up text for better speech
      const cleanText = text
        .replace(/\*\*/g, '') // Remove markdown bold
        .replace(/\*/g, '')   // Remove markdown italic
        .replace(/#{1,6}\s/g, '') // Remove markdown headers
        .replace(/`{1,3}/g, '') // Remove code markers
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // Convert links to just text
        .replace(/\n{2,}/g, '. ') // Convert multiple newlines to pause
        .replace(/\n/g, ' ') // Convert single newlines to space
        .trim();

      if (!cleanText) {
        resolve();
        return;
      }

      // Use provided lang or fall back to effective speech lang
      const speechLang = lang || effectiveSpeechLang;

      // Split long text into chunks for better speech
      const maxChunkLength = 200;
      const sentences = cleanText.match(/[^.!?]+[.!?]+/g) || [cleanText];
      const chunks: string[] = [];
      let currentChunk = '';

      for (const sentence of sentences) {
        if ((currentChunk + sentence).length > maxChunkLength && currentChunk) {
          chunks.push(currentChunk.trim());
          currentChunk = sentence;
        } else {
          currentChunk += sentence;
        }
      }
      if (currentChunk.trim()) {
        chunks.push(currentChunk.trim());
      }

      let chunkIndex = 0;

      const speakNextChunk = () => {
        if (chunkIndex >= chunks.length) {
          setIsSpeaking(false);
          resolve();
          return;
        }

        const utterance = new SpeechSynthesisUtterance(chunks[chunkIndex]);
        
        // Set language based on provided or effective language setting
        utterance.lang = speechLang;
        utterance.rate = 1.0;
        utterance.pitch = 1.0;
        utterance.volume = 1.0;

        // Try to find a good voice for the language
        const voices = synthRef.current?.getVoices() || [];
        const langPrefix = speechLang.split('-')[0];
        const preferredVoice = voices.find(v => 
          v.lang.startsWith(langPrefix) && v.localService
        ) || voices.find(v => 
          v.lang.startsWith(langPrefix)
        ) || voices.find(v => 
          v.lang.startsWith('en')
        );
        
        if (preferredVoice) {
          utterance.voice = preferredVoice;
        }

        utterance.onstart = () => {
          setIsSpeaking(true);
        };

        utterance.onend = () => {
          chunkIndex++;
          if (chunkIndex < chunks.length) {
            // Small delay between chunks for natural pauses
            setTimeout(speakNextChunk, 100);
          } else {
            setIsSpeaking(false);
            resolve();
          }
        };

        utterance.onerror = (event) => {
          setIsSpeaking(false);
          if (event.error !== 'canceled' && event.error !== 'interrupted') {
            console.error('Speech synthesis error:', event.error);
          }
          resolve(); // Resolve anyway to not break the flow
        };

        synthRef.current?.speak(utterance);
      };

      // Ensure voices are loaded
      if (synthRef.current.getVoices().length === 0) {
        synthRef.current.onvoiceschanged = () => {
          speakNextChunk();
        };
        // Fallback if onvoiceschanged doesn't fire
        setTimeout(speakNextChunk, 100);
      } else {
        speakNextChunk();
      }
    });
  }, [effectiveSpeechLang]);

  // Cancel ongoing speech
  const cancelSpeech = useCallback(() => {
    if (synthRef.current) {
      synthRef.current.cancel();
      setIsSpeaking(false);
    }
  }, []);

  // Start mic input (one-time)
  const startMicInput = useCallback(async () => {
    if (!isSupported) {
      setError('Speech recognition is not supported in this browser.');
      return;
    }

    if (isListening) {
      stopRecognition();
      return;
    }

    try {
      const transcript = await listen();
      if (transcript && onTranscript) {
        onTranscript(transcript);
      }
    } catch (e) {
      // Error already handled in listen()
    }
  }, [isSupported, isListening, listen, stopRecognition, onTranscript]);

  // Stop mic input
  const stopMicInput = useCallback(() => {
    stopRecognition();
  }, [stopRecognition]);

  // Voice mode loop
  const voiceModeLoop = useCallback(async () => {
    if (!voiceModeRef.current || !onVoiceModeMessage) return;

    while (voiceModeRef.current && !isProcessingRef.current) {
      isProcessingRef.current = true;

      try {
        // Listen for user input
        const userText = await listen();
        
        if (!voiceModeRef.current) break;

        if (userText.trim()) {
          // Check for stop commands (multilingual)
          const stopCommands = [
            'stop', 'exit', 'quit', 'end', 'close', 'bye', 'goodbye',
            'रुको', 'बंद', 'रुक', // Hindi
            'থামো', 'বন্ধ', // Bengali
            'நிறுத்து', // Tamil
            'ఆపు', // Telugu
            'थांबा', // Marathi
            'રોકો', // Gujarati
            'ನಿಲ್ಲಿಸು', // Kannada
            'നിർത്തുക', // Malayalam
            'ਰੁਕੋ', // Punjabi
          ];
          if (stopCommands.some(cmd => userText.toLowerCase().includes(cmd.toLowerCase()))) {
            await speak(goodbyeRef.current);
            stopVoiceMode();
            break;
          }

          // Get response from backend
          const response = await onVoiceModeMessage(userText);
          
          if (!voiceModeRef.current) break;

          // Speak the response
          await speak(response);
          
          if (!voiceModeRef.current) break;

          // Small delay before listening again
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      } catch (e) {
        if (voiceModeRef.current) {
          // Brief pause before retrying
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }

      isProcessingRef.current = false;
    }
  }, [listen, speak, onVoiceModeMessage]);

  // Start voice mode
  const startVoiceMode = useCallback(async () => {
    if (!isSupported) {
      setError('Speech recognition is not supported in this browser.');
      return;
    }

    if (voiceModeEnabled) {
      stopVoiceMode();
      return;
    }

    // Cancel any ongoing speech first
    cancelSpeech();
    stopRecognition();

    voiceModeRef.current = true;
    isProcessingRef.current = false;
    setVoiceModeEnabled(true);
    setError(null);

    // Greet user with translated greeting
    await speak(greetingRef.current);

    // Start the voice mode loop
    voiceModeLoop();
  }, [isSupported, voiceModeEnabled, cancelSpeech, stopRecognition, speak, voiceModeLoop]);

  // Stop voice mode (defined as a stable function reference)
  const stopVoiceMode = useCallback(() => {
    voiceModeRef.current = false;
    isProcessingRef.current = false;
    setVoiceModeEnabled(false);
    stopRecognition();
    cancelSpeech();
  }, [stopRecognition, cancelSpeech]);

  // Clear error
  const clearError = useCallback(() => {
    setError(null);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      voiceModeRef.current = false;
      stopRecognition();
      cancelSpeech();
    };
  }, [stopRecognition, cancelSpeech]);

  return {
    // State
    isListening,
    isSpeaking,
    voiceModeEnabled,
    currentTranscript,
    interimTranscript,
    language,
    isSupported,
    error,
    
    // Actions
    startMicInput,
    stopMicInput,
    startVoiceMode,
    stopVoiceMode,
    speak,
    cancelSpeech,
    setLanguage,
    clearError,
  };
}

export default useVoice;
