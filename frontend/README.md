# Frontend (PWA local-first)

React + Vite + TypeScript + Dexie. Funciona 100% local, sem backend.

## Comandos
- `npm run dev` — desenvolvimento em http://localhost:5173 (rede local também; o service worker só roda no build)
- `npm test` — testes (Vitest)
- `npm run build && npm run preview` — build de produção, para testar instalação e offline (http://localhost:4173)
- `npm run icons` — regenera os ícones do PWA

## Estrutura
- `app.config.ts` — nome do app e cores (nome ainda provisório)
- `src/domain` — motor de cálculo e validações (puro, sem I/O); testes em `calc.test.ts`
- `src/data` — IndexedDB (Dexie) e repositório (criar, editar, alterar data inicial, reset, excluir)
- `src/ui`, `src/App.tsx` — telas
- `src/i18n/pt-BR.ts` — textos

## Como testar à mão
1. Criar um contador reiniciável com data inicial no passado.
2. Reiniciar e conferir que volta a 0 e entra no histórico.
3. Editar e alterar a data inicial: a contagem desde o reset não muda, e o histórico mostra a alteração.
4. Tentar data inicial futura: deve ser recusada (exceto em contador de meta).
5. Fechar e reabrir: os dados persistem.
6. No build (`preview`), desligar a rede e recarregar: o app continua abrindo.

## Sincronização e conta
Precisa do backend rodando (`../backend`, `./mvn.sh spring-boot:test-run`, porta 8080). Em desenvolvimento o Vite repassa `/api` para ele, então app e API ficam na mesma origem (cookies sem CORS, também pelo IP da rede local).

- `src/api` — cliente HTTP (cookies HttpOnly, cabeçalho CSRF, renovação de sessão em 401)
- `src/sync/queue.ts` — fila de operações no IndexedDB (criar, editar, data inicial, reset, excluir), com compactação
- `src/sync/engine.ts` — envia a fila e recebe o estado do servidor; uma rodada por vez
- `src/sync/session.ts` — login, cadastro, logout, exclusão de conta e vínculo conta ↔ dados locais
- `src/sync/conflicts.ts` — decisões do usuário sobre operações recusadas
- `src/ui/AuthScreen`, `AccountScreen`, `SyncChip`, `LinkPages` — telas

Regras principais: o app funciona sem conta; o consentimento do usuário vem antes de enviar dados locais; logout e exclusão de conta nunca apagam o IndexedDB; ao trocar de conta, os contadores locais ganham ids novos.

Os links dos e-mails (verificação e recuperação de senha) aparecem no log do backend (`[DEV MAIL]`); cole o endereço no navegador.

### Teste contra o backend real
```
E2E_API=http://localhost:8080 E2E_MAIL_LOG=/caminho/do/log-do-backend npx vitest run
```
Sem essas variáveis, os 9 cenários de `sync.e2e.test.ts` são ignorados.

### Testes de ponta a ponta no navegador (Playwright)
```
npm run e2e
```
Roda 13 cenários no Google Chrome da máquina (desktop e Pixel 5): visitante, cadastro, confirmação de e-mail, envio com consentimento, segundo aparelho, modo offline, sair, excluir conta e recuperação de senha. Sobe um backend (porta 18080) e um frontend (15173) próprios, com banco apagado a cada execução; não mexe nos seus dados de desenvolvimento. Os servidores dessas portas precisam estar parados. O Chromium do Playwright não baixa nesta rede (proxy TLS), por isso usa o Chrome instalado.

## Ainda não existe
Envio real de e-mail (só o log do backend), Dockerfile/deploy, tela para ver os conflitos de eventos fora da conta.
