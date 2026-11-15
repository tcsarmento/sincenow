# 06 — Infraestrutura e custos

Preços e limites de planos gratuitos mudam; conferir nos sites dos provedores antes de decidir.

## Fases
**Fase 1 — PWA local (Sprints 1 a 5)**
- Arquivos estáticos em hospedagem gratuita (Cloudflare Pages, Netlify ou GitHub Pages), com CI/CD.
- Sem backend e sem banco.
- Custo: ~R$ 0, além do domínio quando for definido (ordem de R$ 40 a 80 por ano).

**Fase 2 — backend e sincronização (Sprints 6 e 7 em diante)**
Um VPS pequeno com Docker Compose:
- Caddy (HTTPS automático)
- Backend Spring Boot (heap da JVM limitado, ex.: `-Xmx`)
- PostgreSQL (porta não exposta)

Backup diário com `pg_dump`, criptografado, enviado a armazenamento externo (ex.: Cloudflare R2), retenção de 30 dias, teste de restauração mensal.

Custo estimado: cerca de US$ 5 a 10 por mês.

## Itens complementares
- E-mail transacional: Brevo ou Resend na faixa gratuita, atrás de interface `MailSender`.
- CI: GitHub Actions gratuito.
- Monitoramento: UptimeRobot (disponibilidade) e Sentry gratuito (erros, sem dados pessoais).
- DNS e CDN: Cloudflare gratuito.

## Alternativas consideradas
- Oracle Cloud Always Free (ARM): custo zero, disponibilidade e regras de conta instáveis.
- PostgreSQL gerenciado gratuito (Neon, Supabase): têm limites e podem pausar; bons para teste.
- Render, Fly.io, Railway: operação simples, mas planos gratuitos dormem ou têm créditos limitados; podem sair mais caros que o VPS.

## Riscos de custo
Crescimento de usuários (memória e disco) e abuso do sync; este último é coberto pelos limites de requisição.

## Domínio e provedor
Decisão adiada. Prazos: domínio definitivo antes do lançamento público (por causa da origem do IndexedDB) e, para o backend, até a Sprint 6 (cookies no mesmo site, ex.: `app.dominio` e `api.dominio`).
