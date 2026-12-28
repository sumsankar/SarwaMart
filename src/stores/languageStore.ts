import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type Language = 'en' | 'te' | 'hi';

const STORAGE_KEY = 'sarwamart-language';

interface LanguageState {
  language: Language;
  hydrated: boolean;
  setLanguage: (lang: Language) => void;
  hydrateLanguage: () => Promise<void>;
}

export const useLanguageStore = create<LanguageState>((set) => ({
  language: 'en',
  hydrated: false,
  setLanguage: (language) => {
    set({ language });
    AsyncStorage.setItem(STORAGE_KEY, language).catch(() => {});
  },
  hydrateLanguage: async () => {
    try {
      const saved = await AsyncStorage.getItem(STORAGE_KEY);
      if (saved === 'te' || saved === 'hi' || saved === 'en') {
        set({ language: saved, hydrated: true });
        return;
      }
    } catch {
      // ignore storage read errors
    }
    set({ hydrated: true });
  },
}));
