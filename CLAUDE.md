# Contador de Qualquer Coisa (nome provisório)

PWA local-first (React + Vite + TS + Dexie) + backend (Java 21, Spring Boot, Flyway, PostgreSQL). Spec v1.2 nesta pasta.

## Economia de tokens
- Não leia a spec inteira. Use o índice abaixo e leia só o arquivo/seção necessário (Grep antes de Read).
- Tarefa por ID (ex.: CNT-011): `grep` o ID em `07-backlog.md`, depois só as regras citadas.
- Delegue a agentes de `.claude/agents/` (cada um tem escopo e modelo próprios). Use `spec-lookup` para perguntas à spec.
- Resposta curta, em pt-BR. Sem repetir a spec nem resumir o que já foi feito. Liste só decisões e resultados.
- Teste primeiro nas regras de cálculo; rode só os testes afetados.

## Mapa da spec
01 regras (RN013-RN027) · 02 dados · 03 API · 04 PWA/sync · 05 segurança/LGPD · 06 infra · 07 backlog · 08 testes · 09 pendências

## Invariantes (não quebrar)
- "Hoje" e resets usam o `timezoneId` do contador, nunca o fuso do dispositivo. Fuso imutável no MVP.
- Reset online: servidor define o instante, sem `eventDate`. Offline: `clientEventAt` + `origin=OFFLINE`. `id` do evento = chave idempotente.
- Alterar `startDate` não cria RESET, não altera eventos nem `targetDate`; gera auditoria; usa `expectedVersion` (409).
- Data futura proibida em CONTINUOUS/RESETTABLE, validada na aplicação.
- Excluir conta: apaga servidor, mantém IndexedDB, volta a visitante, dados locais viram PENDING, fila descartada.
- Token só em cookie HttpOnly; tokens e senhas só como hash; recurso alheio = 404; sem PII em logs.
- Migrations aplicadas nunca são editadas.

## Pendências
Nome, domínio e provedor ainda indefinidos (ver 09). Não os fixe no código: usar configuração.
