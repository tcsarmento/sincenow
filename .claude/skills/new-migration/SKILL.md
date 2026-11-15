---
name: new-migration
description: Convenções para criar migrations Flyway deste projeto. Use ao criar ou alterar tabelas do PostgreSQL.
argument-hint: <descrição curta da mudança>
---
Mudança: $ARGUMENTS

- Consulte só a tabela afetada em `02-modelo-de-dados.md`.
- Arquivo: `V<próximo número>__<descricao_em_snake_case>.sql` em `db/migration`. Nunca edite uma migration já aplicada; pré-lançamento, apenas as V1 a V6 da spec podem ser reescritas.
- UUID como PK, `TIMESTAMPTZ` para instantes, `DATE` para datas de calendário, FKs com `ON DELETE CASCADE` ligadas a `users`.
- Constraints nomeadas (`chk_...`, `idx_...`). Validação de data futura e de fuso IANA fica na aplicação, não no banco.
- Tokens guardam só `token_hash`. Atualize `02-modelo-de-dados.md` se o modelo mudar.
- Teste a migração em banco limpo antes de concluir.
