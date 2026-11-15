import { isValidDateString, isValidTimezone, localDate } from './calc';
import type { CounterType } from './types';

export type ValidationCode =
  | 'NAME_REQUIRED'
  | 'NAME_TOO_LONG'
  | 'DESCRIPTION_TOO_LONG'
  | 'INVALID_TIMEZONE'
  | 'INVALID_START_DATE'
  | 'START_DATE_FUTURE'
  | 'INVALID_TARGET_DATE'
  | 'TARGET_REQUIRED'
  | 'RESET_NOT_ALLOWED'
  | 'NOT_FOUND';

export class ValidationError extends Error {
  constructor(public readonly codes: ValidationCode[]) {
    super(codes.join(','));
    this.name = 'ValidationError';
  }
}

export const NAME_MAX = 120;
export const DESCRIPTION_MAX = 500;

/** Data inicial futura é proibida em CONTINUOUS e RESETTABLE (RN013), avaliada no fuso do contador. */
export function validateStartDate(
  type: CounterType,
  startDate: string,
  timezoneId: string,
  now: Date,
): ValidationCode[] {
  if (!isValidDateString(startDate)) return ['INVALID_START_DATE'];
  if (type !== 'TARGET' && startDate > localDate(now, timezoneId)) return ['START_DATE_FUTURE'];
  return [];
}

export interface CounterDraft {
  name: string;
  description?: string;
  type: CounterType;
  startDate: string;
  targetDate?: string;
  timezoneId: string;
}

export function validateDraft(draft: CounterDraft, now: Date): ValidationCode[] {
  const codes: ValidationCode[] = [];
  const name = draft.name.trim();
  if (!name) codes.push('NAME_REQUIRED');
  if (name.length > NAME_MAX) codes.push('NAME_TOO_LONG');
  if ((draft.description ?? '').length > DESCRIPTION_MAX) codes.push('DESCRIPTION_TOO_LONG');

  if (!isValidTimezone(draft.timezoneId)) {
    codes.push('INVALID_TIMEZONE');
  } else {
    codes.push(...validateStartDate(draft.type, draft.startDate, draft.timezoneId, now));
  }

  if (draft.type === 'TARGET') {
    if (!draft.targetDate) codes.push('TARGET_REQUIRED');
    else if (!isValidDateString(draft.targetDate)) codes.push('INVALID_TARGET_DATE');
  }
  return codes;
}
