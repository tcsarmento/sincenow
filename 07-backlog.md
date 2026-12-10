# 07 — Backlog

Pontos são esforço relativo (estimativas; os marcados na v1.1.1 e v1.2 são do autor da especificação).

## Novas tarefas v1.1 (52 pontos)
| ID | Épico | Tarefa | Pts |
|---|---|---|---|
| CNT-011 | Motor | Implementar alteração de data inicial | 3 |
| CNT-012 | Motor | Validar data futura | 2 |
| CNT-013 | Motor | Garantir independência entre data inicial e último reset | 3 |
| EVT-009 | Histórico | Registrar alteração de data inicial na auditoria | 3 |
| EVT-010 | Histórico | Bloquear data retroativa no reset | 2 |
| EVT-011 | Histórico | Implementar idempotência de eventos | 3 |
| PWA-013 | PWA | Implementar reset offline | 5 |
| PWA-014 | PWA | Preservar dados após logout e exclusão | 3 |
| AUTH-012 | Autenticação | Implementar recuperação por e-mail | 5 |
| AUTH-013 | Autenticação | Implementar exclusão de conta | 3 |
| AUTH-014 | Autenticação | Implementar retorno ao modo visitante | 3 |
| SYN-019 | Sincronização | Validar eventos offline | 5 |
| SYN-020 | Sincronização | Impedir sincronização após exclusão | 3 |
| SYN-021 | Sincronização | Reimportar dados locais após novo cadastro (inclui reset de estado para PENDING) | 3 |
| SEC-011 | Segurança | Tokens de recuperação de senha | 3 |
| SEC-012 | Segurança | Garantir remoção dos dados remotos | 3 |

## Novas tarefas v1.1.1 (9 pontos)
| ID | Épico | Tarefa | Pts |
|---|---|---|---|
| SYN-022 | Sincronização | Endpoint `/sync/events` com validação de eventos offline | 3 |
| SYN-023 | Sincronização | Operação `START_DATE_CHANGE` na fila, com 409 e `expectedVersion` | 3 |
| AUTH-015 | Autenticação | Refresh tokens e revogação | 3 |

## Novas tarefas v1.2 (50 pontos)
| ID | Épico | Tarefa | Pts | Sprint |
|---|---|---|---|---|
| SEC-013 | Segurança | Argon2id e política de senha | 2 | 6 |
| SEC-014 | Segurança | Limite de requisições | 3 | 6 |
| SEC-015 | Segurança | Cookies HttpOnly e CSRF | 3 | 6 |
| SEC-016 | Segurança | Cabeçalhos: HSTS, CSP e CORS | 2 | 6 |
| SEC-017 | Segurança | Testes de autorização (IDOR) | 3 | 6 e 7 |
| SEC-018 | Segurança | Limites e validação no sync | 2 | 7 |
| SEC-019 | Segurança | Verificação de e-mail | 3 | 6 |
| SEC-020 | Segurança | Varredura de dependências e segredos no CI | 2 | 1 |
| SEC-021 | Segurança | Logs sem dados pessoais | 1 | 6 |
| LGP-001 | LGPD | Política de privacidade e termos | 3 | 8 |
| LGP-002 | LGPD | Exportação de dados | 3 | 7 |
| LGP-003 | LGPD | Retenção de backups e logs | 2 | 8 |
| INF-001 | Infra | Docker Compose, Caddy e Postgres | 3 | 8 |
| INF-002 | Infra | Backup criptografado e teste de restauração | 3 | 8 |
| INF-003 | Infra | Monitoramento | 2 | 8 |
| INF-004 | Infra | Deploy do PWA (CI/CD) | 2 | 1 |
| FRT-001 | Frontend | Setup da stack | 3 | 1 |
| UX-001 | UX | Wireframes das telas | 5 | 1 a 2 |
| UX-002 | UX | Acessibilidade e textos externalizados | 3 | 3 |

**Acréscimo desta versão: 52 + 9 + 50 = 111 pontos** sobre o backlog anterior.

## Novas tarefas v1.2.1 — Notificações (18 pontos; spec em RN028)
| ID | Épico | Tarefa | Pts |
|---|---|---|---|
| NOT-001 | Notificações | Migration `reminder_rule` e `push_subscription`; registro de envio (regra+data) para idempotência | 2 |
| NOT-002 | Notificações | Assinatura Web Push (VAPID) no service worker e endpoints de subscription por dispositivo (só autenticado) | 3 |
| NOT-003 | Notificações | Job `@Scheduled` com catch-up, no `timezoneId` do contador | 3 |
| NOT-004 | Notificações | Regras de lembrete por tipo (TARGET: X dias/no dia/contagem final; CONTINUOUS/RESETTABLE: marcos e aniversário; inatividade, recorde e check-in ficam fora do MVP) | 3 |
| NOT-005 | Notificações | UI "Lembretes" na criação/edição, presets, horário, silenciar e dispositivos; aviso iOS (PWA instalado) | 5 |
| NOT-006 | Notificações | Texto genérico opcional e exclusão de subscriptions/regras ao excluir conta | 2 |

## Novas tarefas v1.2.2 — Feriados nacionais (16 pontos; spec em RN029)
| ID | Épico | Tarefa | Pts |
|---|---|---|---|
| HOL-001 | Feriados | Cálculo local dos feriados do mês (Páscoa, fuso do usuário), TS, testes primeiro | 3 |
| HOL-002 | Feriados | Atualização idempotente (remover passados, criar do mês, dispensados, id determinístico) | 5 |
| HOL-003 | Feriados | Migration V8 e `PATCH/GET /users/me` com `holidaysEnabled`/`holidaysDismissed`; `source`/`holidayKey` nos contadores | 3 |
| HOL-004 | Feriados | UI: chave nas configurações, apagar feriado individual, indicação "feriado" no contador | 3 |
| HOL-005 | Feriados | Visitante → conta (recriar com escopo da conta) e sincronização | 2 |

## Novas tarefas v1.2.3 — Idiomas (21 pontos; spec em RN030)
| ID | Épico | Tarefa | Pts |
|---|---|---|---|
| I18N-001 | Idiomas | Infraestrutura de i18n no frontend (dicionários tipados, detecção, troca ao vivo, seletor na Conta e no login, `<html lang>`) | 5 |
| I18N-002 | Idiomas | Traduzir os dicionários para en e nl, com teste de paridade de chaves | 5 |
| I18N-003 | Idiomas | Migration V9 e `users.language` (register, PATCH/GET /users/me) | 3 |
| I18N-004 | Idiomas | E-mails e textos de push no idioma da conta | 5 |
| I18N-005 | Idiomas | Nomes dos feriados por idioma e renomeação ao trocar; datas por locale; `lang` no service worker | 3 |

## Sprints
| Sprint | Entrega | Principais alterações |
|---|---|---|
| 1 | Fundação | Projetos, Docker, PostgreSQL, CI, deploy do PWA, setup do frontend, wireframes, varredura no CI |
| 2 | Motor | Cálculos, fusos e alteração de datas |
| 3 | Interface | Dashboard, CRUD, personalização, acessibilidade |
| 4 | Persistência | IndexedDB, histórico, reset e auditoria |
| 5 | PWA | Offline, instalação e reset offline |
| 6 | Autenticação | E-mail, senha, recuperação, verificação, sessões, segurança |
| 7 | Sincronização | Migração, conflitos, exclusão de conta, exportação |
| 8 | Produção | Segurança final, LGPD, backup, infra e publicação |

A complexidade adicional está nas sprints 4, 6 e 7. Recomendação: entregar o MVP local antes de investir na sincronização.

## Próxima entrega técnica
Contratos de domínio e casos de teste do `CounterCalculationService`, base do frontend e do backend.
