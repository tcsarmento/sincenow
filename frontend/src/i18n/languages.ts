/** RN030: idiomas suportados, detecção e locale de Intl. Funções puras, sem DOM. */
export const LANGUAGES = ['pt-BR', 'en', 'nl'] as const;
export type Language = (typeof LANGUAGES)[number];

/** Cada idioma no próprio nome (independe do idioma em uso). */
export const LANGUAGE_NAMES: Record<Language, string> = {
  'pt-BR': 'Português',
  en: 'English',
  nl: 'Nederlands',
};

const LOCALES: Record<Language, string> = { 'pt-BR': 'pt-BR', en: 'en-GB', nl: 'nl-NL' };

export const localeOf = (lang: Language): string => LOCALES[lang];

export const isLanguage = (v: unknown): v is Language => typeof v === 'string' && (LANGUAGES as readonly string[]).includes(v);

/** `pt*` → pt-BR, `en*` → en, `nl*` → nl; o primeiro idioma reconhecido vence; outro → en. */
export function detectLanguage(preferred: readonly string[] | undefined): Language {
  for (const tag of preferred ?? []) {
    const base = String(tag).toLowerCase().split(/[-_]/)[0];
    if (base === 'pt') return 'pt-BR';
    if (base === 'en') return 'en';
    if (base === 'nl') return 'nl';
  }
  return 'en';
}
