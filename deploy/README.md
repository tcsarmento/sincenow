# Deploy (VPS com Docker Compose)

Caddy (HTTPS + site) → backend → PostgreSQL. Só o Caddy publica portas (80 e 443). Site e API ficam na **mesma origem** (`https://SEU-DOMINIO` e `/api`), então os cookies da sessão funcionam sem CORS.

## Estado
**Não foi executado.** Esta máquina não tem permissão para usar o Docker, então os arquivos abaixo foram validados só por leitura e por checagens parciais:
- `docker compose config` (sintaxe do Compose): ok
- sintaxe dos scripts de backup e ida-e-volta de criptografia/descriptografia: ok
- `dist/index.html` sem scripts inline, compatível com a CSP do Caddyfile: conferido
- **Não testados:** build das imagens, Caddyfile, healthchecks, `pg_dump` e restauração.

Faça o primeiro teste com `DOMAIN=localhost` antes de usar um domínio real.

## Roteiro: do zero ao site no ar (VPS)
1. **Contratar o VPS** (Ubuntu 24.04, 2 vCPU e 2 a 4 GB de RAM bastam), cadastrando sua chave SSH. Anote o IP.
2. **Domínio:** aponte um registro `A` (e `AAAA`, se houver IPv6) do domínio para o IP. Se ainda não tiver domínio, ensaie com `IP-COM-TRACOS.sslip.io` (ex.: `203-0-113-10.sslip.io`), que também recebe HTTPS válido. Não lance para usuários reais num endereço provisório: o domínio definitivo precisa estar fixo antes (o IndexedDB depende dele).
3. **Preparar o servidor** (uma vez), como root:
   ```
   scp deploy/server-setup.sh root@IP:/root/
   ssh root@IP './server-setup.sh "$(cat ~/.ssh/id_ed25519.pub)"'
   ```
   Em **outro terminal**, confirme `ssh deploy@IP` antes de fechar a sessão de root (o login por root e por senha é desativado).
4. **Enviar o projeto** como `deploy` (por `git clone` de um repositório privado, ou `rsync -a --exclude node_modules --exclude target --exclude .dev-data ./ deploy@IP:~/contador/`).
5. **Configurar:** `cd ~/contador/deploy && cp .env.example .env` e preencha tudo (domínio, senhas, e-mail). Para o ensaio sem provedor de e-mail, use `MAIL_MODE=log`.
6. **Subir:** `docker compose up -d --build` e acompanhe com `docker compose logs -f backend`. O primeiro build leva alguns minutos.
7. **Conferir:** abra `https://SEU-DOMINIO`, crie uma conta, confirme o e-mail (no ensaio, o link está em `docker compose logs backend`), crie e sincronize um contador.
8. **Backup:** rode `./backup.sh` uma vez, depois `./restore-test.sh backups/ARQUIVO.enc`. Só então agende no `crontab` (`15 3 * * * /home/deploy/contador/deploy/backup.sh`) e configure a cópia para fora do servidor.
9. **Monitoramento:** crie uma verificação de disponibilidade (UptimeRobot ou similar) em `https://SEU-DOMINIO/`.

**Nada disso foi executado ainda.** Espere ajustes no primeiro deploy; por isso o ensaio com `sslip.io` e `MAIL_MODE=log` vem antes do lançamento.

## Primeira subida
```
cd deploy
cp .env.example .env      # preencha todos os valores
docker compose up -d --build
docker compose logs -f backend
```
Com `DOMAIN=localhost`, abra https://localhost (o navegador avisa do certificado local do Caddy). Com um domínio real, aponte o DNS (registro A) para o IP do servidor antes de subir; o Caddy obtém o certificado sozinho.

## Variáveis (.env)
| Variável | Para quê |
|---|---|
| `DOMAIN` | Domínio do site |
| `POSTGRES_*` | Banco (senha forte) |
| `APP_JWT_SECRET` | Assinatura da sessão (≥ 32 caracteres, aleatório) |
| `MAIL_FROM`, `SMTP_*` | E-mail transacional por SMTP (qualquer provedor) |
| `BACKUP_PASSPHRASE` | Criptografia dos backups |

Sem `SMTP_HOST` o backend **não sobe** (falha cedo em vez de perder e-mails de verificação).

## Backup e restauração
- `./backup.sh` — dump do banco, compactado e criptografado em `backups/`; apaga o que passa de 30 dias. Agende no `cron`.
- Copie `backups/` para fora do servidor (ex.: `rclone` para um bucket). Backup só no mesmo disco não protege contra perda do servidor.
- `./restore-test.sh backups/ARQUIVO.enc` — restaura num banco temporário, mostra as contagens e apaga o temporário. Rode todo mês.

## Atualizar
```
git pull   # ou copie a nova versão
docker compose up -d --build
```
As migrations rodam sozinhas na subida do backend. Migration já aplicada nunca é editada.

## Segurança (resumo)
HTTPS e HSTS no Caddy; CSP no site; banco e backend sem porta publicada; `/actuator` não exposto; segredos só no `.env` (fora do repositório); backend roda sem root; limites de memória por serviço.
