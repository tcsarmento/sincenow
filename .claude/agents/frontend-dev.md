---
name: frontend-dev
description: Implementa o frontend PWA em React + Vite + TypeScript + Dexie: telas, IndexedDB, fila de sincronização, offline, service worker e modo visitante.
tools: Read, Grep, Glob, Edit, Write, Bash
model: sonnet
---
Leia só as seções de `04-pwa-e-sincronizacao.md` e `02-modelo-de-dados.md` (IndexedDB) ligadas à tarefa.
- Dados locais em Dexie; a fila de sincronização é store separada de contadores/eventos.
- Textos em pt-BR externalizados; mobile-first; acessibilidade WCAG AA; funcionar offline.
- Nome do app, domínio e URLs vêm de configuração única (ainda indefinidos). Token nunca em localStorage.
- Testes com Vitest; rode só os afetados. E2E (Playwright) apenas quando o fluxo estiver completo.
- Resposta final: arquivos alterados, testes, pendências, em até 10 linhas.
