import type { CounterResult, CounterType } from '../domain/types';
import type { ValidationCode } from '../domain/validation';

export const t = {
  newCounter: 'Novo contador',
  editCounter: 'Editar contador',
  emptyTitle: 'Nenhum contador ainda',
  emptyHint: 'Crie o primeiro para contar dias desde, até ou sem qualquer coisa.',
  back: 'Voltar',
  save: 'Salvar',
  cancel: 'Cancelar',
  edit: 'Editar',
  delete: 'Excluir',
  reset: 'Reiniciar contador',
  confirmReset: 'Confirmar reinício agora',
  resetNote: 'O reinício usa a data de hoje no fuso do contador e não pode ser retroativo.',
  confirmDelete: 'Excluir definitivamente',
  deleteNote: 'Apaga o contador e todo o histórico neste dispositivo.',
  holidayBadge: 'Feriado',
  holidayToday: 'é hoje',
  deleteHolidayNote:
    'Este contador de feriado não volta até você desligar e ligar de novo "Feriados nacionais" na tela Conta.',
  history: 'Histórico',
  noHistory: 'Sem eventos ainda.',
  resetEvent: 'Reiniciado',
  localEvent: 'registrado neste dispositivo',
  startDateChanged: (from: string, to: string) => `Data inicial alterada de ${from} para ${to}`,
  fields: {
    name: 'Nome',
    description: 'Descrição (opcional)',
    type: 'Tipo',
    startDate: 'Data inicial',
    targetDate: 'Data-alvo',
    timezone: 'Fuso horário',
    color: 'Cor',
    favorite: 'Favorito',
  },
  timezoneLocked: 'O fuso não pode ser alterado depois de criado.',
  holidayDateLocked: 'A data de um feriado não pode ser alterada.',
  timezoneCreateHint: 'Depois de criado, o fuso não poderá ser alterado.',
  startingOn: 'desde',
  targetOn: 'meta em',
  timezoneShort: 'fuso',
  offline: 'Funciona sem internet. Seus dados ficam neste dispositivo.',
  theme: 'Tema',
  themeModes: { system: 'automático', light: 'claro', dark: 'escuro' },
  install: {
    title: 'Instalar o app',
    text: 'Instale o SinceNow para abrir direto da tela inicial, mesmo sem internet.',
    iosText: 'No iPhone: toque em Compartilhar e depois em "Adicionar à Tela de Início".',
    action: 'Instalar',
    later: 'Agora não',
    gotIt: 'Entendi',
  },
} as const;

export const typeLabels: Record<CounterType, string> = {
  CONTINUOUS: 'Contínuo (dias desde)',
  RESETTABLE: 'Reiniciável (dias sem)',
  TARGET: 'Meta (dias até)',
};

const errors: Record<ValidationCode, string> = {
  NAME_REQUIRED: 'Informe um nome.',
  NAME_TOO_LONG: 'O nome pode ter até 120 caracteres.',
  DESCRIPTION_TOO_LONG: 'A descrição pode ter até 500 caracteres.',
  INVALID_TIMEZONE: 'Fuso horário inválido.',
  INVALID_START_DATE: 'Data inicial inválida.',
  START_DATE_FUTURE: 'A data inicial não pode estar no futuro para este tipo de contador.',
  INVALID_TARGET_DATE: 'Data-alvo inválida.',
  TARGET_REQUIRED: 'Informe a data-alvo.',
  RESET_NOT_ALLOWED: 'Só contadores reiniciáveis podem ser reiniciados.',
  NOT_FOUND: 'Contador não encontrado.',
};

export const errorMessage = (code: ValidationCode) => errors[code];

export function resultLabel({ days, kind }: CounterResult): string {
  const unit = days === 1 ? 'dia' : 'dias';
  if (kind === 'REMAINING') return days === 1 ? 'dia restante' : 'dias restantes';
  if (kind === 'AFTER_TARGET') return days === 0 ? 'meta alcançada hoje' : `${unit} após a meta`;
  return unit;
}

/** YYYY-MM-DD → DD/MM/AAAA */
export function formatDate(date: string): string {
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
}

export function formatInstant(iso: string, timezoneId: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: timezoneId,
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(iso));
}
