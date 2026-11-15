# 04 — PWA e sincronização

## PWA e site
PWA e site são o mesmo build: acessível por URL e instalável. A origem (domínio) define o armazenamento do IndexedDB e do service worker; **mudar de domínio depois do lançamento faz os usuários perderem os dados locais**. O domínio definitivo deve estar decidido antes do lançamento público. Em desenvolvimento usa-se uma URL gratuita do provedor.

O nome provisório fica em configuração única (manifest, título), para trocar sem refatorar.

## Telas mínimas
Dashboard; criar/editar contador (com seleção de fuso e aviso de imutabilidade); detalhe e histórico; confirmação de reset; login, cadastro, recuperação de senha e verificação de e-mail; configurações da conta com aviso de exclusão; tela de conflito. Acessibilidade WCAG AA, mobile-first, funcionamento offline, textos em pt-BR externalizados.

## Comportamento da sincronização
| Operação | Comportamento |
|---|---|
| Alterar data inicial | Sincroniza nova data (com `expectedVersion`) e gera auditoria |
| Reiniciar online | Servidor define o instante |
| Reiniciar offline | Enfileira evento com `clientEventAt` e fuso original |
| Alterar fuso | Não permitido no MVP |
| Excluir conta | Desativa a sincronização, mantém cópia local, descarta a fila |
| Login posterior | Oferece migração dos dados locais |
| Sem e-mail verificado | Sincronização bloqueada |

## Reset offline
1. Registra o instante local como `Instant` e o fuso do contador.
2. Salva na fila do IndexedDB com `eventId` (UUID).
3. Ao sincronizar, o servidor valida: não está no futuro (tolerância de 5 min) e é posterior ao último RESET e ao `startDate`.
4. Aceito: grava com `origin = OFFLINE`. Rejeitado: o evento é preservado como `CONFLICT` e o usuário decide (registrar no instante da sincronização ou descartar).
5. O relógio do dispositivo não é fonte confiável; o registro nunca finge confirmação de horário pelo servidor.

## Alteração de data inicial offline
Entra na fila como `START_DATE_CHANGE`. O servidor gera a auditoria ao aplicar, com `source: "OFFLINE"` e `clientChangedAt`. Versão divergente → 409 e `CONFLICT` no cliente. Mudanças seguidas no mesmo contador podem ser agrupadas.

## Exclusão de conta e recuperação
Ao excluir, os dados locais voltam para `PENDING` e `version = 0`, a fila é descartada e o app volta ao modo visitante. Se o usuário criar outra conta, é tratado como novo usuário e pode importar o que está no IndexedDB (todos sobem como criação). Falha na migração mantém os dados locais.
