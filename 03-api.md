# 03 — API REST (v1)

Base: `/api/v1`. Todo acesso a contador confere o dono (404 se for de outro usuário).

## Contadores
### PATCH /counters/{id}/start-date
Request: `{ "startDate": "2025-03-01", "expectedVersion": 4 }`
Response: `{ "id": "...", "startDate": "2025-03-01", "currentDays": 624 }`
- Valida existência, dono e data (não futura em CONTINUOUS e RESETTABLE).
- Registra auditoria, incrementa a versão.
- Versão diferente da atual → **409** com o estado atual do contador.

### POST /counters/{id}/reset
- Sem corpo; sem `eventDate`. Cabeçalho `Idempotency-Key: <uuid>`, que vira o `id` do evento.
- Response: `{ "counterId": "...", "eventType": "RESET", "currentDays": 0 }`
- Repetição com a mesma chave devolve o resultado original (200) sem criar evento.
- Reset não usa `version` (evento só de acréscimo).

## Sincronização
### POST /sync/events
Recebe eventos feitos offline: `eventId`, `counterId`, `clientEventAt`, `timezoneId`. Aplica a validação da RN014 e grava com `origin = OFFLINE`. Rejeições voltam por evento, sem derrubar o lote. Limites: 1 MB e 200 operações por lote.

Operações de contador (criar, editar, alterar data inicial) seguem o mesmo lote, incluindo a operação `START_DATE_CHANGE` com `newStartDate`, `clientChangedAt` e `expectedVersion`.

## Autenticação
| Método | Endpoint | Descrição |
|---|---|---|
| POST | /auth/register | Cadastro (envia verificação); aceita `language` opcional (`pt-BR`, `en`, `nl`; padrão `en`; 400 se inválido) |
| POST | /auth/login | Login |
| POST | /auth/logout | Logout (revoga refresh token) |
| POST | /auth/refresh | Rotaciona o refresh token |
| POST | /auth/forgot-password | Solicitar recuperação (resposta sempre igual) |
| POST | /auth/reset-password | Alterar senha com token |
| POST | /auth/verify-email | Confirmar e-mail |
| POST | /auth/resend-verification | Reenviar confirmação |

## Lembretes (autenticado; recurso alheio = 404)
| Método | Endpoint | Descrição |
|---|---|---|
| GET | /counters/{id}/reminders | Listar regras do contador |
| POST | /counters/{id}/reminders | Criar regra (máx. 5; 422 acima) |
| PATCH | /counters/{id}/reminders/{ruleId} | Alterar ou ativar/desativar |
| DELETE | /counters/{id}/reminders/{ruleId} | Remover |
| GET | /push/vapid-public-key | Chave pública VAPID |
| POST | /push/subscriptions | Registrar dispositivo |
| GET | /push/subscriptions | Listar dispositivos |
| DELETE | /push/subscriptions/{id} | Remover dispositivo |

## Usuário
| Método | Endpoint | Descrição |
|---|---|---|
| GET | /users/me | Consultar usuário (inclui `genericPushText`) |
| PATCH | /users/me | Atualizar preferências, todos os campos opcionais: `{"genericPushText": boolean, "holidaysEnabled": boolean, "holidaysDismissed": ["YYYY-MM-DD:SLUG"], "language": "pt-BR" | "en" | "nl"}` (400 se tipo inválido; lista com no máximo 20 itens). `GET /users/me` devolve os quatro campos (idioma inválido: 400) |
| GET | /users/me/export | Exportar todos os dados em JSON |
| DELETE | /users/me | Excluir conta |

`DELETE /users/me`: identifica o usuário, apaga os dados na nuvem (inclusive eventos, auditorias, regras de lembrete e subscriptions), invalida sessões, revoga tokens e confirma, em uma transação. A API não retorna dados depois disso.
