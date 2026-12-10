import { en } from './en';
import { nl } from './nl';
import { ptBR, type Dictionary } from './pt-BR';
import type { Language } from './languages';

export const DICTIONARIES: Record<Language, Dictionary> = { 'pt-BR': ptBR, en, nl };
