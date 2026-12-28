import { useLanguageStore, Language } from '../stores/languageStore';
import { messages } from './messages';

// SarwaMart Mobile translations — mirrors SarwaMart_UI-1/src/i18n/index.ts.
// The English text is the key: t('Live listings') returns Telugu or Hindi for the active language,
// or the English text itself when untranslated, so a screen never shows a blank.
// Supports both named placeholders t('{count} results', { count: 3 }) and positional t('Step {0} of 7', { 0: 2 }).

export type { Language };

export const LANGUAGES: Array<{
  code: Language;
  label: string;
  english: string;
  short: string;
}> = [
  { code: 'en', label: 'English', english: 'English', short: 'EN' },
  { code: 'te', label: 'తెలుగు', english: 'Telugu', short: 'తె' },
  { code: 'hi', label: 'हिन्दी', english: 'Hindi', short: 'हि' },
];

const LANGUAGE_INDEX: Record<Exclude<Language, 'en'>, number> = { te: 0, hi: 1 };

// Precomputed lowercase lookup index for case-insensitive fallback (e.g. uppercase headers/eyebrows)
const LOWER_MESSAGES: Record<string, [string, string]> = {};
for (const [k, v] of Object.entries(messages)) {
  const lk = k.trim().toLowerCase();
  if (!(lk in LOWER_MESSAGES)) {
    LOWER_MESSAGES[lk] = v;
  }
}

export type Vars = Record<string, string | number | null | undefined>;

const fill = (text: string, vars?: Vars): string =>
  vars
    ? text.replace(/\{(\w+)\}/g, (match, name) =>
        vars[name] != null ? String(vars[name]) : match
      )
    : text;

/** Text in the current language (English when untranslated). */
export const t = (text: string | null | undefined, vars?: Vars): string => {
  if (text == null || text === '') return '';
  const language = useLanguageStore.getState().language;
  if (language === 'en') return fill(text, vars);
  const trimmed = text.trim();
  const entry = messages[text] ?? messages[trimmed] ?? LOWER_MESSAGES[trimmed.toLowerCase()];
  const translated = entry?.[LANGUAGE_INDEX[language]];
  return fill(translated || text, vars);
};

/** Re-renders the calling component when the language changes; returns the current language. */
export const useLanguage = (): Language => useLanguageStore(s => s.language);

/** For components that prefer a local t; subscribes to language changes. */
export const useT = () => {
  useLanguage();
  return t;
};

export { useLanguageStore };
