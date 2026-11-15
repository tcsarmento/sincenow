import type { QueueOp } from '../sync/types';

export const a = {
  signIn: 'Entrar',
  signUp: 'Criar conta',
  account: 'Conta',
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
  downloadData: 'Baixar meus dados',
  signOut: 'Sair',
  signOutNote: 'Seus contadores continuam neste aparelho.',
  deleteAccount: 'Excluir minha conta',
  deleteTitle: 'Excluir a conta?',
  deleteBullets: (pending: number) => [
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
} as const;

export const syncText = {
  idle: 'Sincronizado',
  syncing: 'Sincronizando…',
  offline: 'Sem conexão',
  error: 'Falha ao sincronizar',
  verify: 'Confirme seu e-mail',
  consent: 'Enviar dados?',
  guest: 'Entrar',
  pending: (n: number) => `${n} pendente${n === 1 ? '' : 's'}`,
  conflict: (n: number) => `${n} conflito${n === 1 ? '' : 's'}`,
};

const apiErrors: Record<string, string> = {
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
};

export function apiErrorMessage(e: unknown): string {
  const code = e instanceof Error ? ((e as { codes?: string[] }).codes?.[0] ?? (e as { code?: string }).code ?? e.message) : '';
  return apiErrors[code] ?? apiErrors[(e as Error)?.message] ?? 'Não foi possível concluir. Tente novamente.';
}

const reasons: Record<string, string> = {
  VERSION_CONFLICT: 'Este contador foi alterado em outro aparelho.',
  FUTURE_EVENT: 'O horário do reset está no futuro (relógio do aparelho adiantado?).',
  BEFORE_LAST_RESET: 'Já existe um reset mais recente no servidor.',
  BEFORE_START_DATE: 'O reset é anterior à data inicial do contador.',
  TIMEZONE_MISMATCH: 'O fuso do reset não confere com o do contador.',
  COUNTER_NOT_FOUND: 'Este contador não existe mais na conta.',
  RESET_NOT_ALLOWED: 'Este contador não aceita reset.',
  ID_TAKEN: 'Este contador conflita com outro da conta.',
  START_DATE_FUTURE: 'A data inicial está no futuro.',
};

export function conflictText(op: QueueOp, counterName?: string): string {
  const what: Record<QueueOp['type'], string> = {
    CREATE_COUNTER: 'Criação',
    UPDATE_COUNTER: 'Edição',
    START_DATE_CHANGE: 'Mudança de data inicial',
    RESET_EVENT: 'Reinício',
    DELETE_COUNTER: 'Exclusão',
  };
  const reason = reasons[op.conflict?.reason ?? ''] ?? 'O servidor recusou esta alteração.';
  return `${what[op.type]} de “${counterName ?? 'contador'}”: ${reason}`;
}
