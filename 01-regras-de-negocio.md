# 01 — Regras de negócio

## Decisões oficiais
| Assunto | Decisão |
|---|---|
| Alteração da data inicial | Permitida livremente |
| Reinicialização | Somente na data atual |
| Fuso horário | Preservar o fuso original do contador |
| Exclusão de conta | Manter dados locais como visitante |
| Cadastro | E-mail e senha |

## Tipos de contador
`CONTINUOUS`, `RESETTABLE`, `TARGET`.

## RN013 — Alteração da data inicial
- Pode ser alterada livremente depois da criação.
- Recalcula os dias imediatamente.
- Não cria evento RESET e não apaga eventos existentes.
- Não permite data futura em CONTINUOUS e RESETTABLE (validação na aplicação, no fuso do contador; não é CHECK de banco).
- Em TARGET, não altera `targetDate`; os dois campos são independentes.
- Gera registro em auditoria, separado do histórico de reinicializações.
- Em RESETTABLE: antes do primeiro reset conta-se desde `startDate`; depois, desde o último RESET. Alterar `startDate` após um reset não muda a contagem atual.
- Exemplo (hoje = 15/11/2026): 01/01/2025 → 683 dias; alterando para 01/03/2025 → 624 dias.

## RN014 — Reinicialização somente na data atual
- Não existe reset retroativo.
- Fluxo: solicitar → confirmar → servidor identifica o instante atual no fuso do contador → registra RESET → contador mostra 0 dia.
- Online: o servidor gera o instante; a requisição não tem `eventDate`.
- Offline: o app registra `clientEventAt` e envia na sincronização (ver 04). O evento é marcado `origin = OFFLINE`, sem fingir validação de horário.
- Validação na sincronização: `clientEventAt` não pode estar no futuro (tolerância de 5 minutos, valor sugerido) e deve ser posterior ao último RESET e ao `startDate`.
- Se falhar: evento fica `CONFLICT` no cliente; o usuário escolhe registrar no instante da sincronização ou descartar.
- Idempotência: o `id` do evento é a chave idempotente; no reset online o `Idempotency-Key` vira o `id`. Repetir devolve o resultado original sem duplicar.

## RN015 — Fuso horário original
- Cada contador tem `timezoneId` IANA (ex.: America/Belem), definido na criação, imutável no MVP.
- Validado com `ZoneId.of()` no backend.
- Cálculos, "hoje" e resets usam o fuso do contador, nunca o do dispositivo.
- Mudança de fuso no futuro exigirá ação explícita com confirmação de como a contagem será reinterpretada.

## RN016 — Exclusão de conta
- Remove a conta e todos os dados no servidor (contadores, eventos, auditorias, tokens), em transação com ON DELETE CASCADE.
- Invalida sessões e revoga tokens de recuperação.
- O app limpa credenciais, mas **mantém o IndexedDB** e volta ao modo visitante; a sincronização é desativada e a fila é descartada.
- Ao excluir, contadores e eventos locais voltam para `PENDING` e `version = 0`, para poderem ser importados por uma conta nova. Uma nova conta é um novo usuário, sem referência oculta à anterior.
- Aviso obrigatório antes de confirmar: pendências podem não chegar ao servidor; a cópia local fica só naquele dispositivo e não é criptografada; backups no servidor expiram em até 30 dias.
- A API não retorna dados depois da exclusão.

Fluxo:
```
Solicitar exclusão → avisar → confirmar → DELETE /users/me
  ├─ Sucesso → limpar credenciais e sessão → descartar fila → manter IndexedDB → modo visitante
  └─ Falha   → manter sessão, fila e dados → informar erro
```

## RN017 — Cadastro e autenticação
E-mail e senha; login; logout; recuperação de senha por e-mail; exclusão de conta. Google Login fora do MVP.

## RN018 — Senhas
Argon2id; mínimo 10 e máximo 128 caracteres; rejeitar senhas muito comuns.

## RN019 — Sessão
- Access token de 15 min; refresh token de 30 dias, rotacionado a cada uso.
- Cookie `HttpOnly`, `Secure`, `SameSite=Lax`; nunca `localStorage`.
- App e API no mesmo site. CSRF: cabeçalho customizado obrigatório em requisições que alteram dados.

## RN020 — Limites
| Endpoint | Limite |
|---|---|
| Login | 5 tentativas / 15 min por e-mail e por IP |
| Forgot-password | 3 / hora |
| Cadastro | 10 / hora por IP |
| Sync | 60 / min por usuário |

Payload do sync: máx. 1 MB e 200 operações por lote. Validar todos os campos (ZoneId, tamanhos, UUIDs).

## RN021 — Enumeração de e-mails
Login e forgot-password respondem igual exista a conta ou não. O cadastro duplicado retorna erro de validação (troca consciente, mitigada pelo limite).

## RN022 — Verificação de e-mail
Cadastro envia link de confirmação. O app funciona sem confirmar, mas a sincronização só é ativada após confirmação.

## RN023 — Transporte e cabeçalhos
HTTPS obrigatório, HSTS, CSP restritiva sem scripts inline, CORS limitado à origem do app, `X-Content-Type-Options`, `Referrer-Policy`.

## RN024 — Autorização
Todo acesso confere o dono do contador. Contador de outro usuário responde 404. Vale para `/sync`.

## RN025 — Logs e segredos
Sem senha, token ou e-mail em claro nos logs (usar ID). Segredos em variáveis de ambiente. CI com varredura de dependências e segredos.

## RN026 — Dados e direitos (LGPD)
Dados tratados: e-mail, hash de senha, contadores e histórico. Nomes de contador podem ser sensíveis (saúde, vícios, relacionamentos): sem analytics de terceiros, disco criptografado, logs mínimos. Acesso/portabilidade via exportação JSON; exclusão via RN016; correção pelo próprio usuário.

## RN027 — Retenção
Backups e logs por no máximo 30 dias. A política de privacidade informa que dados excluídos podem permanecer em backups até esse prazo.

## RN028 — Lembretes (Web Push)
- Só para usuários com conta. Visitantes não recebem push (apenas avisos dentro do app). Ao criar conta, os contadores migrados entram sem lembretes e o app oferece ativá-los.
- Regra de lembrete = tipo + gatilho + horário. Horário por contador, padrão 09:00 no `timezoneId` do contador. Máximo de 5 regras por contador (validado no servidor).
- Gatilhos no MVP: TARGET: faltando X dias corridos antes da `targetDate`, no dia da meta, contagem final (todo dia nos últimos N dias). CONTINUOUS/RESETTABLE: marcos (presets 7, 30, 100, 365 dias ou número inteiro > 0 informado) e aniversário (mensal/anual na data).
- `ANNIVERSARY`: `value` é o intervalo em meses (1 = mensal, 12 = anual); dia 31 em mês curto vira o último dia do mês; o dia inicial não conta. `FINAL_COUNTDOWN` com N: os N dias terminando no dia da meta. Janela de atraso fechada (24h exatas ainda envia). Horário em lacuna de horário de verão avança.
- Fora do MVP: inatividade, recorde e check-in diário.
- Envio idempotente: registro regra+data; datas já enviadas não são reenviadas.
- Atraso: envia se o atraso for de até 24h; depois descarta.
- Reset em RESETTABLE: marcos recomeçam do último reset; configuração mantida.
- Alterar `startDate` ou `targetDate`: recalcula os disparos sem reenviar o já enviado.
- Meta atingida (TARGET): envia "no dia da meta" (se ativo) e desativa as regras do contador; nova `targetDate` futura permite reativar.
- Vários lembretes do mesmo usuário no mesmo horário: uma única notificação agrupada. Clique abre o detalhe do contador; se agrupada, abre o dashboard.
- Texto usa o nome do contador por padrão; opção de texto genérico nas configurações (nome pode ser sensível).
- Entrega para todos os dispositivos ativos; subscription que retorna 404/410 é removida.
- Exclusão de conta apaga regras e subscriptions.

## RN029 — Feriados nacionais como contadores
- Opção "Feriados nacionais" (desligada por padrão). Ligada, o app mantém contadores TARGET dos feriados **do mês corrente** que ainda não passaram (data >= hoje). Em 10/12/2026, só o Natal.
- Feriados (lei federal, 10): Confraternização Universal (1/1), Sexta-feira Santa (Páscoa − 2 dias), Tiradentes (21/4), Dia do Trabalho (1/5), Independência (7/9), N. Sra. Aparecida (12/10), Finados (2/11), Proclamação da República (15/11), Consciência Negra (20/11, só a partir de 2024), Natal (25/12). Carnaval e Corpus Christi (pontos facultativos) ficam fora. Cálculo local, sem API externa; Páscoa pelo algoritmo gregoriano (Meeus/Jones/Butcher).
- Contador criado: `type=TARGET`, `name`=nome do feriado, `startDate`=dia da criação, `targetDate`=data do feriado, `timezoneId`=fuso do usuário na criação (imutável, RN anteriores), `source=HOLIDAY`, `holidayKey`=`YYYY-MM-DD:SLUG`. "Hoje" e "mês corrente" usam o fuso do usuário.
- Atualização local, idempotente, ao abrir o app, ao voltar ao primeiro plano e ao ligar a opção: (1) remove contadores HOLIDAY com `targetDate` anterior a hoje (o do dia do feriado fica até o fim do dia, mostrando "é hoje"); (2) cria os do mês corrente com data >= hoje, que não existam e não tenham sido dispensados. Sem job de servidor.
- Apagar um feriado individualmente o dispensa: não é recriado. Desligar a opção remove só contadores HOLIDAY e limpa os dispensados (ligar de novo os restaura). Contadores do usuário nunca são tocados. Nome e cor editados são preservados; a `targetDate` de um contador HOLIDAY não é editável.
- Opção por conta: logado, `users.holidays_enabled` e `users.holidays_dismissed` valem para todos os dispositivos; visitante guarda só local. Id do contador determinístico (UUIDv5 de `escopo:holidayKey`, escopo = id do usuário) e índice único (`user_id`, `holiday_key`) evitam duplicatas entre dispositivos. Ao criar conta, os de feriado do visitante são descartados e recriados com o escopo da conta.
- Sem lembretes por padrão; o usuário pode adicionar regras RN028 manualmente. Remover o contador apaga as regras (CASCADE).

## RN030 — Idiomas (pt-BR, en, nl)
- Idiomas: `pt-BR`, `en`, `nl`. O usuário escolhe; troca vale na hora, sem recarregar.
- Idioma inicial (sem escolha): idioma do navegador (`navigator.languages`): `pt*` → pt-BR, `en*` → en, `nl*` → nl; qualquer outro → `en`.
- Escolha por conta: logado, `users.language` vale em todos os dispositivos; visitante guarda só local. Ao criar conta, o idioma em uso do visitante vira o da conta e vai no cadastro (e-mail de verificação já sai nele). Ao entrar em conta existente, vale o da conta.
- Escopo: interface, nomes dos feriados, textos de push (individual, agrupado e genérico), e-mails de verificação e recuperação de senha, formato de data/hora/número pelo idioma. Fora: páginas legais (entram quando os textos jurídicos existirem).
- Seletor na tela Conta (também para visitante) e na tela de login/cadastro, com cada idioma no próprio nome: Português, English, Nederlands.
- Feriados: ao trocar de idioma, contadores HOLIDAY cujo nome ainda é o nome padrão (em qualquer dos 3 idiomas) são renomeados para o novo idioma; nome editado pelo usuário é preservado. A renomeação sincroniza como edição comum, então o backend (push) já vê o nome certo.
- Textos pelo backend (e-mail e push) usam `users.language`. Contas existentes recebem `pt-BR` na migração, para não mudar o que já recebem; no cadastro, idioma ausente vira `en` e idioma inválido é 400.
- `<html lang>` e o `lang` das notificações do service worker acompanham o idioma. Traduções de en e nl devem ter revisão de falante nativo antes do lançamento público.

## Decisões complementares
- Data futura: proibida em CONTINUOUS e RESETTABLE; em TARGET a data-alvo manda.
- Fuso imutável no MVP.
- Armazenar o identificador IANA completo, não o deslocamento UTC.
