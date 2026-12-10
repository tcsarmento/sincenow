# Contador de Qualquer Coisa — Especificação v1.2

Nome provisório (ainda não definido). Documentação apenas; nenhum código foi implementado.

## Índice
1. [01-regras-de-negocio.md](01-regras-de-negocio.md) — RN013 a RN027 e regras do motor
2. [02-modelo-de-dados.md](02-modelo-de-dados.md) — PostgreSQL, migrations, IndexedDB
3. [03-api.md](03-api.md) — endpoints REST
4. [04-pwa-e-sincronizacao.md](04-pwa-e-sincronizacao.md) — PWA, offline, fila e conflitos
5. [05-seguranca-e-lgpd.md](05-seguranca-e-lgpd.md) — segurança, privacidade, retenção
6. [06-infraestrutura-e-custos.md](06-infraestrutura-e-custos.md) — deploy e custos
7. [07-backlog.md](07-backlog.md) — tarefas, pontos e sprints
8. [08-testes.md](08-testes.md) — cenários de teste
9. [09-pendencias.md](09-pendencias.md) — decisões em aberto

## Visão geral
- Aplicação **PWA local-first**: o mesmo build é o site (acesso por URL) e o app instalável.
- Dados no **IndexedDB**; sincronização opcional com **PostgreSQL** para quem criar conta.
- Gratuito e sem anúncios. Cadastro opcional (e-mail e senha).
- Stack proposta: React + Vite + TypeScript + Dexie; Java 21 + Spring Boot + Flyway + PostgreSQL.

## Versões
- v1.1: decisões consolidadas (data inicial, reset, fuso, exclusão de conta, cadastro).
- v1.1.1: correções (reset offline, idempotência, sessões, conflito, migrations).
- v1.2: segurança, LGPD, infraestrutura, UX e stack.
- v1.2.1: notificações Web Push só para usuários com conta (09, 07 NOT-001 a NOT-006).
- v1.2.2: feriados nacionais como contadores do mês corrente (RN029, 07 HOL-001 a HOL-005).
- v1.2.3: idiomas pt-BR, en e nl (RN030, 07 I18N-001 a I18N-005).

## Observação
As regras RN001 a RN012 (versões anteriores) não constavam do material recebido e não estão reproduzidas aqui. Em conflito, valem as decisões desta versão.
