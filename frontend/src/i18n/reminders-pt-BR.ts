import { apiErrorMessage } from './account-pt-BR';
import type { ReminderErrorCode, ReminderKind, ReminderRule } from '../domain/reminders';

export const r = {
  title: 'Lembretes',
  intro: 'Receba uma notificação neste e em outros aparelhos. Os lembretes usam o fuso do contador.',
  guestInvite: 'Quer ser avisado? Crie uma conta para receber lembretes por notificação.',
  guestCta: 'Criar conta',
  verifyFirst: 'Confirme seu e-mail para ativar lembretes.',
  offline: 'Sem conexão. Lembretes só podem ser alterados online.',
  loading: 'Carregando lembretes…',
  loadError: 'Não foi possível carregar os lembretes.',
  notSynced: 'Este contador ainda não foi sincronizado com a conta. Os lembretes ficam disponíveis assim que ele for.',
  draftHint: 'Os lembretes serão ativados quando o contador for salvo na sua conta.',
  none: 'Nenhum lembrete configurado.',
  limit: (max: number) => `Limite de ${max} lembretes por contador.`,
  limitReached: 'Limite de lembretes atingido. Remova um para adicionar outro.',
  timeLabel: 'Horário dos lembretes',
  timeHint: 'No fuso do contador. Padrão: 09:00.',
  active: 'Lembretes ativos neste contador',
  mutedNote: 'Silenciado: nenhuma notificação será enviada para este contador.',
  presets: 'Atalhos',
  basic: 'Básico',
  intense: 'Intenso',
  presetAdded: (n: number) => (n === 1 ? '1 lembrete adicionado.' : `${n} lembretes adicionados.`),
  presetSkipped: (n: number) => `${n} não couberam no limite.`,
  presetNothing: 'Esse atalho não tem nada novo para adicionar.',
  add: 'Adicionar lembrete',
  addKind: 'Tipo de lembrete',
  value: 'Valor',
  remove: 'Remover',
  removeFor: (label: string) => `Remover lembrete: ${label}`,
  kinds: {
    DAYS_BEFORE: 'Faltando X dias para a meta',
    ON_TARGET: 'No dia da meta',
    FINAL_COUNTDOWN: 'Contagem final (todo dia nos últimos N dias)',
    MILESTONE: 'Marco de dias',
    ANNIVERSARY: 'Aniversário',
  } satisfies Record<ReminderKind, string>,
  daysBefore: 'Quantos dias antes',
  finalDays: 'Quantos dias de contagem final',
  milestoneCustom: 'Outro número de dias',
  milestonePick: 'Marco',
  anniversaryMonthly: 'Mensal',
  anniversaryYearly: 'Anual',
  anniversaryPick: 'Repetição',
  invalid: {
    KIND_INVALID: 'Esse tipo de lembrete não vale para este contador.',
    VALUE_INVALID: 'Informe um número inteiro maior que zero.',
    TIME_INVALID: 'Informe um horário válido (HH:mm).',
    DUPLICATE: 'Esse lembrete já existe.',
    LIMIT: 'Limite de lembretes atingido.',
  } satisfies Record<ReminderErrorCode, string>,
  postCreateFailed: 'O contador foi criado, mas os lembretes não puderam ser ativados. Abra Editar para configurá-los.',
};

const dias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;

export function ruleLabel(rule: Pick<ReminderRule, 'kind' | 'value'>): string {
  const n = rule.value ?? 0;
  switch (rule.kind) {
    case 'DAYS_BEFORE':
      return `${n === 1 ? 'Falta' : 'Faltam'} ${dias(n)} para a meta`;
    case 'ON_TARGET':
      return 'No dia da meta';
    case 'FINAL_COUNTDOWN':
      return `Contagem final: todo dia nos últimos ${dias(n)}`;
    case 'MILESTONE':
      return `Ao completar ${dias(n)}`;
    case 'ANNIVERSARY':
      return n === 1 ? 'Aniversário mensal' : n === 12 ? 'Aniversário anual' : `Aniversário a cada ${n} meses`;
  }
}

const serverErrors: Record<string, string> = {
  REMINDER_LIMIT: r.limitReached,
  PUSH_NOT_CONFIGURED: 'As notificações ainda não estão disponíveis neste servidor.',
  KIND_INVALID: r.invalid.KIND_INVALID,
  VALUE_INVALID: r.invalid.VALUE_INVALID,
  TIME_INVALID: r.invalid.TIME_INVALID,
};

export function reminderErrorMessage(e: unknown): string {
  const code = (e as { codes?: string[]; code?: string })?.codes?.[0] ?? (e as { code?: string })?.code ?? '';
  return serverErrors[code] ?? apiErrorMessage(e);
}

export const p = {
  title: 'Notificações',
  enable: 'Ativar notificações neste aparelho',
  enabledHere: 'Notificações ativas neste aparelho.',
  disable: 'Desativar neste aparelho',
  denied: 'A permissão foi negada. Libere as notificações nas configurações do navegador e tente de novo.',
  iosInstall:
    'No iPhone e no iPad, as notificações só funcionam com o app instalado: toque em Compartilhar e em “Adicionar à Tela de Início”, abra o app por lá e ative aqui.',
  unsupported: 'Este navegador não suporta notificações push.',
  devices: 'Aparelhos com notificações',
  noDevices: 'Nenhum aparelho registrado.',
  thisDevice: 'este aparelho',
  since: (d: string) => `desde ${d}`,
  removeDevice: (name: string) => `Remover aparelho ${name}`,
  genericText: 'Texto genérico nas notificações',
  genericHint: 'Esconde o nome do contador: a notificação mostra só “Lembrete”. Útil se o nome for sensível.',
  offline: 'Sem conexão. Notificações só podem ser alteradas online.',
  verifyFirst: 'Confirme seu e-mail para ativar notificações.',
};
