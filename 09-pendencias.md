# 09 — Pendências e decisões em aberto

## Decisões adiadas
| Item | Prazo | Observação |
|---|---|---|
| Nome do app | Antes do lançamento público | Nome provisório em configuração única |
| Domínio | Antes do lançamento público; para o backend, até a Sprint 6 | Mudar depois do lançamento faz perder o IndexedDB dos usuários |
| Provedor do VPS | Até a Sprint 6 | Ver 06 |
| Provedor de e-mail | Até a Sprint 6 | Brevo ou Resend, atrás de `MailSender` |

## Decididas
- 2026-12-10: notificações via Web Push (VAPID, gratuito, sem provedor externo), **só para usuários com conta**; visitantes só têm avisos dentro do app. Backend com `@Scheduled` e catch-up idempotente (registro regra+data); UptimeRobot mantém o Render ativo. Regras completas em RN028 (01); dados em 02 (V7); API em 03; testes TST-050 a TST-065. Fora do MVP: inatividade, recorde e check-in diário.

- 2026-12-10: feriados nacionais como contadores TARGET do mês corrente, por conta, atualizados localmente ao abrir o app (RN029 em 01; V8 em 02; PATCH /users/me em 03; TST-070 a TST-085; HOL-001 a HOL-005). Só lei federal (sem Carnaval/Corpus Christi); sem lembretes por padrão.

- 2026-12-10: idiomas pt-BR, en e nl (RN030 em 01; V9 em 02; 03; TST-090 a TST-103; I18N-001 a I18N-005). Escolha por conta (visitante local), detecção pelo navegador com `en` como reserva, tudo traduzido exceto páginas legais. Falta: revisão das traduções en e nl por falante nativo antes do lançamento público.

## Decisões a confirmar (propostas pelo autor da especificação)
1. React, Vite, TypeScript e Dexie no frontend.
2. Brevo ou Resend para e-mail.
3. E-mail verificado obrigatório para sincronizar.
4. Cadastro duplicado revela que o e-mail existe (mitigado por limite de requisições).
5. Access token de 15 min e refresh de 30 dias.
6. Retenção de 30 dias para backups e logs.
7. Tolerância de 5 minutos para eventos offline no futuro.

## Desvios da spec feitos no backend (revisar)
- Limite de login por IP: 20 por 15 min (a spec dizia 5 por e-mail **e** por IP); 5 por IP bloquearia redes compartilhadas. Por e-mail continua 5.
- Lista de senhas comuns embutida é curta (24 itens); trocar por uma lista grande antes do lançamento.
- Identidade visual: nome **SinceNow** (decidido em 2026-11-16), estilo limpo e moderno, paleta índigo→violeta, fonte Inter empacotada (`frontend/src/fonts`, licença OFL), ícones gerados por `npm run icons`. Falta: domínio e textos legais.
- Modo gratuito (Render + Neon + Brevo): `BrevoMailSender` (API HTTP, `APP_MAIL_MODE=brevo`), site servido pelo backend (`SiteConfig`, CSP por caminho em `CspFilter`), perfil `free` e `Dockerfile.free`. Testado localmente; build da imagem, blueprint, Neon e Brevo reais **não testados** (`deploy/render/README.free.md`).
- Envio de e-mail: `SmtpMailSender` pronto e testado com servidor SMTP embutido; falta escolher o provedor e testar com ele. `LoggingMailSender` só em desenvolvimento; o padrão agora é `smtp` (sem SMTP configurado o backend não sobe).
- `DELETE /users/me` não pede a senha de novo; considerar reautenticação para evitar exclusão com sessão roubada.
- Atrás do Caddy, o IP real vem de `X-Forwarded-For` (`forward-headers-strategy: native`, só de proxies internos); configurado, **não testado em produção**.
- Deploy (`deploy/`): Dockerfiles, Compose, Caddyfile e backup escritos mas **não executados** (sem acesso ao Docker nesta máquina).
- Endpoints adicionais não listados em 03-api: `GET/POST/PATCH/DELETE /counters`, `GET /counters/{id}/events` e `/audit`.
- Backend em Java 21 via sdkman; o JDK 17 do sistema não é usado.

## Itens ainda não especificados
- Política de privacidade e termos de uso (texto).
- Contato para solicitações do titular de dados e procedimento de incidente.
- Regras RN001 a RN012 das versões anteriores (não constavam do material recebido).
- Design visual das telas (wireframes em UX-001).

## Prontidão
Sprints 1 e 2 (fundação e motor de cálculo) podem começar sem nenhum item acima resolvido, exceto a confirmação da stack (item 1).
