import type { CounterType } from '../domain/types';
import type { ReminderErrorCode, ReminderKind } from '../domain/reminders';
import type { ValidationCode } from '../domain/validation';
import type { QueueOp } from '../sync/types';
import type { CounterResult } from '../domain/types';

/**
 * Dicionário pt-BR: fonte de verdade do tipo `Dictionary`. en e nl devem satisfazê-lo (paridade em compilação).
 * Textos com gramática própria (plural, concordância) são funções.
 */
const ruleKinds = {
  DAYS_BEFORE: 'Faltando X dias para a meta',
  ON_TARGET: 'No dia da meta',
  FINAL_COUNTDOWN: 'Contagem final (todo dia nos últimos N dias)',
  MILESTONE: 'Marco de dias',
  ANNIVERSARY: 'Aniversário',
} satisfies Record<ReminderKind, string>;

const dias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;

export const ptBR = {
  t: {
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
    colorNames: {
      '#4f46e5': 'Índigo',
      '#0d9488': 'Verde-água',
      '#e11d48': 'Rosa',
      '#f59e0b': 'Âmbar',
      '#8b5cf6': 'Violeta',
      '#0ea5e9': 'Azul-céu',
    } as Record<string, string>,
    favoriteMark: 'favorito',
    conflictMark: 'conflito de sincronização',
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
  },
  typeLabels: {
    CONTINUOUS: 'Contínuo (dias desde)',
    RESETTABLE: 'Reiniciável (dias sem)',
    TARGET: 'Meta (dias até)',
  } as Record<CounterType, string>,
  validation: {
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
  } as Record<ValidationCode, string>,
  resultLabel: ({ days, kind }: CounterResult): string => {
    const unit = days === 1 ? 'dia' : 'dias';
    if (kind === 'REMAINING') return days === 1 ? 'dia restante' : 'dias restantes';
    if (kind === 'AFTER_TARGET') return days === 0 ? 'meta alcançada hoje' : `${unit} após a meta`;
    return unit;
  },

  language: {
    label: 'Idioma',
    hint: 'Vale para a interface, os feriados e as notificações.',
    saveFailed: 'Idioma alterado só neste aparelho. Ele será salvo na conta quando houver conexão.',
  },

  a: {
    signIn: 'Entrar',
    signUp: 'Criar conta',
    account: 'Conta',
    accountState: (text: string) => `Conta: ${text}`,
    email: 'E-mail',
    password: 'Senha',
    newPassword: 'Nova senha',
    passwordHint: 'Mínimo de 10 caracteres.',
    haveAccount: 'Já tenho conta',
    noAccount: 'Criar uma conta',
    forgot: 'Esqueci minha senha',
    sendLink: 'Enviar link',
    forgotSent: 'Se o e-mail estiver cadastrado, enviamos um link para criar uma nova senha.',
    guestTitle: 'Você está usando o app sem conta',
    guestText:
      'Seus contadores ficam salvos neste aparelho. Com uma conta, eles são sincronizados e você pode usá-los em outros dispositivos.',
    verifyTitle: 'Confirme seu e-mail',
    verifyText: 'A sincronização só começa depois da confirmação. Enviamos um link para o seu e-mail.',
    resend: 'Reenviar e-mail',
    resent: 'E-mail reenviado.',
    verified: 'E-mail confirmado',
    verifyingEmail: 'Confirmando seu e-mail…',
    emailConfirmed: 'E-mail confirmado! A sincronização já pode começar.',
    resetTitle: 'Criar nova senha',
    resetDone: 'Senha alterada. Entre com a nova senha.',
    continueApp: 'Ir para o app',
    consentTitle: 'Enviar os dados deste aparelho para a conta?',
    consentText: (n: number) =>
      n === 1
        ? 'Há 1 contador neste aparelho que ainda não está nesta conta.'
        : `Há ${n} contadores neste aparelho que ainda não estão nesta conta.`,
    consentYes: 'Enviar para a conta',
    consentLater: 'Agora não',
    consentLaterNote: 'Nada será enviado enquanto você não aceitar.',
    syncNow: 'Sincronizar agora',
    lastSync: (when: string) => `Última sincronização: ${when}`,
    neverSynced: 'Ainda não sincronizou.',
    pendingCount: (n: number) => `${n} pendente${n === 1 ? '' : 's'}`,
    downloadData: 'Baixar meus dados',
    exportFileName: 'meus-dados.json',
    signOut: 'Sair',
    signOutNote: 'Seus contadores continuam neste aparelho.',
    deleteAccount: 'Excluir minha conta',
    deleteTitle: 'Excluir a conta?',
    deleteBullets: (pending: number): string[] => [
      'A conta e todos os dados dela no servidor serão apagados. Cópias de segurança expiram em até 30 dias.',
      'Os contadores que estão neste aparelho continuam aqui e você segue usando o app como visitante. Essa cópia fica só neste aparelho e não é criptografada.',
      pending > 0
        ? `Há ${pending} alteraç${pending === 1 ? 'ão' : 'ões'} ainda não enviada${pending === 1 ? '' : 's'}; elas não chegarão ao servidor.`
        : 'Não há alterações pendentes de envio.',
    ],
    deleteConfirm: 'Excluir conta definitivamente',
    conflicts: 'Precisa da sua decisão',
    conflictMine: 'Manter a minha alteração',
    conflictServer: 'Usar a versão do servidor',
    conflictNow: 'Registrar agora',
    conflictDiscard: 'Descartar',
    conflictRecreate: 'Recriar na conta',
    conflictDeleteLocal: 'Excluir este contador daqui',
    working: 'Aguarde…',
  },
  syncText: {
    idle: 'Sincronizado',
    syncing: 'Sincronizando…',
    offline: 'Sem conexão',
    error: 'Falha ao sincronizar',
    verify: 'Confirme seu e-mail',
    consent: 'Enviar dados?',
    guest: 'Entrar',
    pending: (n: number) => `${n} pendente${n === 1 ? '' : 's'}`,
    conflict: (n: number) => `${n} conflito${n === 1 ? '' : 's'}`,
  },
  apiErrors: {
    INVALID_CREDENTIALS: 'E-mail ou senha incorretos.',
    EMAIL_TAKEN: 'Já existe uma conta com esse e-mail.',
    INVALID_EMAIL: 'Informe um e-mail válido.',
    PASSWORD_TOO_SHORT: 'A senha precisa ter ao menos 10 caracteres.',
    PASSWORD_TOO_LONG: 'A senha pode ter no máximo 128 caracteres.',
    PASSWORD_TOO_COMMON: 'Essa senha é muito comum. Escolha outra.',
    INVALID_TOKEN: 'Link inválido ou expirado. Peça um novo.',
    RATE_LIMITED: 'Muitas tentativas. Aguarde um pouco e tente de novo.',
    EMAIL_NOT_VERIFIED: 'Confirme seu e-mail para sincronizar.',
    NETWORK: 'Sem conexão com o servidor. Tente novamente.',
    REMINDER_LIMIT: 'Limite de lembretes atingido. Remova um para adicionar outro.',
    PUSH_NOT_CONFIGURED: 'As notificações ainda não estão disponíveis neste servidor.',
    KIND_INVALID: 'Esse tipo de lembrete não vale para este contador.',
    VALUE_INVALID: 'Informe um número inteiro maior que zero.',
    TIME_INVALID: 'Informe um horário válido (HH:mm).',
    UNKNOWN: 'Não foi possível concluir. Tente novamente.',
  } as Record<string, string>,
  conflict: {
    what: {
      CREATE_COUNTER: 'Criação',
      UPDATE_COUNTER: 'Edição',
      START_DATE_CHANGE: 'Mudança de data inicial',
      RESET_EVENT: 'Reinício',
      DELETE_COUNTER: 'Exclusão',
    } as Record<QueueOp['type'], string>,
    reasons: {
      VERSION_CONFLICT: 'Este contador foi alterado em outro aparelho.',
      FUTURE_EVENT: 'O horário do reset está no futuro (relógio do aparelho adiantado?).',
      BEFORE_LAST_RESET: 'Já existe um reset mais recente no servidor.',
      BEFORE_START_DATE: 'O reset é anterior à data inicial do contador.',
      TIMEZONE_MISMATCH: 'O fuso do reset não confere com o do contador.',
      COUNTER_NOT_FOUND: 'Este contador não existe mais na conta.',
      RESET_NOT_ALLOWED: 'Este contador não aceita reset.',
      ID_TAKEN: 'Este contador conflita com outro da conta.',
      START_DATE_FUTURE: 'A data inicial está no futuro.',
    } as Record<string, string>,
    unknownReason: 'O servidor recusou esta alteração.',
    defaultName: 'contador',
    line: (what: string, name: string, reason: string) => `${what} de “${name}”: ${reason}`,
  },

  r: {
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
    kinds: ruleKinds,
    daysBefore: 'Quantos dias antes',
    finalDays: 'Quantos dias de contagem final',
    milestoneCustom: 'Outro número de dias',
    milestonePick: 'Marco',
    milestoneButton: (n: number) => `${n} dias`,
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
    rule: (kind: ReminderKind, n: number): string => {
      switch (kind) {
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
    },
  },
  p: {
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
    unknownDevice: 'Aparelho',
    /** Título da notificação quando o payload vem sem título. */
    fallbackTitle: 'Lembrete',
  },
  h: {
    title: 'Feriados nacionais',
    text: 'Cria contadores dos feriados do mês e os atualiza sozinho. Os que já passaram saem da lista.',
    needsInternet: 'Conectado a uma conta, esta opção precisa de internet para ser alterada.',
    error: 'Não foi possível alterar agora. Tente novamente.',
    names: {
      CONFRATERNIZACAO: 'Confraternização Universal',
      SEXTA_SANTA: 'Sexta-feira Santa',
      TIRADENTES: 'Tiradentes',
      TRABALHO: 'Dia do Trabalho',
      INDEPENDENCIA: 'Independência do Brasil',
      APARECIDA: 'Nossa Senhora Aparecida',
      FINADOS: 'Finados',
      REPUBLICA: 'Proclamação da República',
      NATAL: 'Natal',
      CONSCIENCIA_NEGRA: 'Dia da Consciência Negra',
    },
  },
};

export type Dictionary = typeof ptBR;

export type HolidaySlug = keyof Dictionary['h']['names'];
