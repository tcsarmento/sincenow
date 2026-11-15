---
name: implement-task
description: Implementa uma tarefa do backlog pelo ID (ex.: /implement-task CNT-011), lendo só o necessário da spec e delegando ao agente certo.
argument-hint: <ID da tarefa, ex.: CNT-011>
---
Tarefa: $ARGUMENTS

1. `grep` o ID em `07-backlog.md` (épico, descrição, pontos, sprint). Não leia o arquivo todo.
2. Descubra as regras (RN) e testes (TST) relacionados com Grep em `01-` e `08-`; leia só essas linhas.
3. Escolha o agente: CNT/EVT (motor) → `domain-engine`; AUTH/SYN/SEC/LGP (servidor) → `backend-dev`; PWA/FRT/UX → `frontend-dev`; INF → `devops`; apenas testes → `test-writer`.
4. Passe ao agente: ID, descrição, RN/TST relevantes e os invariantes do `CLAUDE.md` que se aplicam. Teste primeiro.
5. Se tocar autenticação, sync ou exclusão de conta, rode `security-reviewer` no final.
6. Responda com: o que mudou, testes, desvios da spec. Se uma regra for ambígua, registre em `09-pendencias.md` em vez de decidir sozinho.
