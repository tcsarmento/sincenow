# 08 — Testes

Ferramentas: Vitest (frontend), testes de integração no backend, Playwright (E2E).

## Motor de contadores
| ID | Cenário | Esperado |
|---|---|---|
| TST-001 | Alterar data inicial contínuo | Recalcular dias |
| TST-002 | Alterar data inicial reiniciável sem reset | Recalcular dias |
| TST-003 | Alterar data inicial após reset | Preservar contagem desde o último reset |
| TST-004 | Alterar data inicial para futuro | Rejeitar |
| TST-005 | Reiniciar hoje | Registrar evento |
| TST-006 | Reset retroativo pela API | Rejeitar |
| TST-007 | Reset em outro fuso | Usar fuso original |
| TST-008 | Viajar para outro fuso | Preservar cálculo |
| TST-009 | Alterar fuso do dispositivo | Não alterar contador |
| TST-010 | Meta alcançada | Exibir dias após a meta |
| TST-025 | Data inicial "amanhã" em um fuso e "hoje" em outro | Aceitar ou rejeitar conforme o fuso do contador |

## Autenticação e exclusão
| ID | Cenário | Esperado |
|---|---|---|
| TST-011 | Cadastro com e-mail válido | Conta criada |
| TST-012 | Cadastro com e-mail duplicado | Erro de validação |
| TST-013 | Senha incorreta | Login negado |
| TST-014 | Recuperação de senha | Token de recuperação válido |
| TST-015 | Excluir conta | Dados remotos excluídos |
| TST-016 | Excluir conta | IndexedDB preservado |
| TST-017 | Após exclusão | Aplicação em modo visitante |
| TST-018 | Login em outro dispositivo | Dados disponíveis após sincronização |
| TST-026 | Excluir conta, criar outra e importar | Todos os contadores sobem como criação |

## Lembretes
| ID | Cenário | Esperado |
|---|---|---|
| TST-050 | TARGET com "faltando 7 dias" | Dispara 7 dias corridos antes, no horário do contador |
| TST-051 | Horário e dia no fuso do contador | Ignora o fuso do dispositivo |
| TST-052 | Marco de 30 dias em CONTINUOUS | Dispara no 30º dia |
| TST-053 | Reset em RESETTABLE | Marcos recomeçam do último reset; regra mantida |
| TST-054 | Alterar `startDate`/`targetDate` | Recalcula; não reenvia o já enviado |
| TST-055 | Meta atingida | Envia "no dia da meta" e desativa regras |
| TST-056 | Atraso de até 24h (reinício) | Envia uma única vez |
| TST-057 | Atraso maior que 24h | Descarta |
| TST-058 | Job executado duas vezes | Sem duplicar (UNIQUE regra+data) |
| TST-059 | Sexta regra por contador | Aceita; a sexta é rejeitada |
| TST-060 | Vários lembretes no mesmo horário | Uma notificação agrupada; clique abre o dashboard |
| TST-061 | Subscription com 404/410 | Removida |
| TST-062 | Visitante tenta registrar push | Rejeitado (não autenticado) |
| TST-063 | Contador de outro usuário | 404 |
| TST-064 | Excluir conta | Regras e subscriptions apagadas |
| TST-065 | Texto genérico ativo | Notificação sem o nome do contador |

## Feriados nacionais (RN029)
| ID | Cenário | Esperado |
|---|---|---|
| TST-070 | Sexta-feira Santa 2026 e 2027 | 03/04/2026 e 26/03/2027 |
| TST-071 | Mês sem feriado | Nenhum contador criado |
| TST-072 | Opção ligada em 10/12/2026 | Só o Natal |
| TST-073 | Feriado hoje entra; feriado já passado no mês não entra | Conforme data >= hoje |
| TST-074 | Dia seguinte ao feriado | Contador removido |
| TST-075 | Virada de mês | Antigos removidos, novos do mês criados |
| TST-076 | Atualização executada duas vezes | Sem duplicar (mesmo id) |
| TST-077 | Apagar um feriado | Não volta; desligar e ligar restaura |
| TST-078 | Desligar a opção | Remove só `source=HOLIDAY`; contadores do usuário intactos |
| TST-079 | Nome/cor editados | Preservados na atualização |
| TST-080 | Fuso do usuário | "Hoje" e mês no fuso do usuário, não UTC |
| TST-081 | Dois dispositivos da mesma conta | Sem duplicata (id determinístico e índice único) |
| TST-082 | Consciência Negra antes de 2024 | Não é feriado |
| TST-083 | Visitante cria conta | Contadores de feriado recriados com o escopo da conta |
| TST-084 | PATCH /users/me com tipos inválidos | 400 |
| TST-085 | Excluir conta | Contadores de feriado apagados |

## Idiomas (RN030)
| ID | Cenário | Esperado |
|---|---|---|
| TST-090 | Detecção pelo navegador | pt-PT/pt-BR → pt-BR; en-US → en; nl-BE → nl; es → en |
| TST-091 | Visitante escolhe idioma | Persiste localmente e vale na próxima abertura |
| TST-092 | Logado altera o idioma | Salvo na conta; outro dispositivo adota |
| TST-093 | Visitante cria conta | Idioma em uso vai no cadastro e vira o da conta |
| TST-094 | Login em conta existente | Vale o idioma da conta |
| TST-095 | Trocar idioma | Interface muda na hora, sem recarregar |
| TST-096 | Paridade de chaves | Todas as chaves existem em pt-BR, en e nl (teste automático) |
| TST-097 | E-mails de verificação e recuperação | Saem no idioma da conta |
| TST-098 | Push individual, agrupado e genérico | Saem no idioma da conta |
| TST-099 | `language` inválido em register e PATCH | 400 |
| TST-100 | Trocar idioma com feriados ligados | Nome padrão é renomeado; nome editado é preservado |
| TST-101 | Datas e números | Formatados pelo locale do idioma |
| TST-102 | `<html lang>` e `lang` da notificação | Acompanham o idioma |
| TST-103 | Conta existente após a migração V9 | `language = pt-BR` |

## Sincronização
| ID | Cenário | Esperado |
|---|---|---|
| TST-019 | Reset offline | Evento enfileirado |
| TST-020 | Sincronizar reset válido | Evento importado |
| TST-021 | Repetir requisição (mesmo `eventId` ou `Idempotency-Key`) | Não duplicar evento |
| TST-022 | Alteração concorrente | Detectar conflito (409) |
| TST-023 | Excluir conta com fila pendente | Não enviar operações após exclusão |
| TST-024 | Falha na migração | Manter dados locais |
| TST-037 | Reset offline sincronizado dias depois | Aceito com `origin = OFFLINE` |

## Segurança e privacidade
| ID | Cenário | Esperado |
|---|---|---|
| TST-027 | Excesso de tentativas de login | Bloqueio temporário |
| TST-028 | Acesso a contador de outro usuário (todos os endpoints) | 404 |
| TST-029 | Forgot-password com e-mail inexistente | Mesma resposta do existente |
| TST-030 | Cookies da sessão | Flags HttpOnly, Secure e SameSite |
| TST-031 | Requisição sem cabeçalho CSRF | Rejeitada |
| TST-032 | Sync sem e-mail verificado | Bloqueado |
| TST-033 | Payload acima do limite | Rejeitado |
| TST-034 | Exportação de dados | JSON completo, só do usuário |
| TST-035 | Restauração de backup em ambiente limpo | Dados íntegros |
| TST-036 | Cabeçalhos de segurança | Presentes |

## E2E principal (Playwright)
1. Abrir o app sem cadastro
2. Criar contador contínuo
3. Alterar data inicial
4. Criar contador reiniciável
5. Reiniciar contador
6. Consultar histórico
7. Fechar e reabrir o app
8. Verificar persistência
9. Criar conta e verificar e-mail
10. Sincronizar contadores
11. Excluir conta
12. Verificar dados locais
13. Continuar como visitante

Deve rodar antes do lançamento.
