---
name: log-decision
description: Registra uma decisão tomada (nome, domínio, provedor, regra ambígua) na spec, sem reler os documentos. Use quando o usuário decidir algo pendente.
argument-hint: <decisão>
---
Decisão: $ARGUMENTS

1. Em `09-pendencias.md`, localize o item com Grep e mova-o para uma seção "Decididas" com data e a decisão (uma linha).
2. Se a decisão alterar uma regra, edite só a linha afetada no arquivo correspondente (`01-` a `08-`) e acrescente a versão (ex.: v1.2.1) no `README.md`.
3. Se afetar invariantes, atualize `CLAUDE.md`.
4. Responda em 2 linhas: o que foi registrado e onde.
