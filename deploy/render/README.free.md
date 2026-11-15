# Validação gratuita: Render (1 serviço) + Neon + Brevo

Para validar com poucas pessoas antes de pagar. Mesmo código do VPS; muda só como é empacotado e hospedado.

**Estado:** o código (site servido pelo backend, envio por API HTTP, perfil `free`) tem testes automáticos (backend: 62, frontend: 42) e foi testado rodando localmente. O que **não foi testado**: build da imagem (`Dockerfile.free`), o `render.free.yaml`, Neon, Brevo de verdade e o comportamento atrás do proxy do Render. Limites e preços abaixo são de memória: confira nos sites.

## Arquitetura
| Peça | Onde | Custo |
|---|---|---|
| Site + API | **um** Web Service Docker no Render (plano free) | grátis |
| Banco | Neon (PostgreSQL) | grátis |
| E-mail | API HTTP da Brevo | grátis (limite diário) |

**Por que um serviço só:** `onrender.com` é sufixo público. Site e API em serviços separados seriam "sites diferentes" e o cookie de sessão não seguiria nas requisições. Aqui o backend entrega o site (`SiteConfig`) e a API na mesma origem, como no VPS.

## Passo a passo
1. **Repositório privado no GitHub** com o projeto (ainda não existe Git). `.gitignore`: `node_modules`, `dist`, `target`, `.dev-data`, `.env`.
2. **Neon:** crie o projeto e o banco. Copie os dados da conexão **direta** (host sem `-pooler`: o pooler pode atrapalhar as migrations do Flyway). Monte a URL JDBC:
   `jdbc:postgresql://HOST/NOME_DO_BANCO?sslmode=require`, mais usuário e senha à parte.
3. **Brevo:** crie a conta, **verifique um remetente** (um e-mail seu) e gere uma chave de API. Um remetente Gmail/Outlook costuma cair em spam; sem domínio próprio isso é esperado na validação.
4. **Render:** *New → Blueprint*, aponte para o repositório e para `deploy/render/render.free.yaml` (ou copie para a raiz como `render.yaml`). Preencha os segredos pedidos: `SPRING_DATASOURCE_URL`, `_USERNAME`, `_PASSWORD`, `APP_MAIL_FROM`, `BREVO_API_KEY`.
5. **Depois do 1º deploy**, o Render mostra o endereço (`https://contador-xxxx.onrender.com`). Coloque esse valor em `APP_URL` e `APP_ALLOWED_ORIGIN` e reimplante. Sem isso os links dos e-mails apontam para o endereço errado.
6. Abra o endereço, crie uma conta, confirme pelo e-mail, crie um contador e sincronize.
7. **Opcional, manter acordado:** o plano free dorme após ~15 min sem acesso. Um monitor (UptimeRobot, a cada 5 min em `/actuator/health`) mantém o serviço acordado; 750 h/mês cobrem um serviço o mês todo. Confira se os termos do Render permitem.

## O que esperar
- **Primeiro acesso depois de dormir:** ~1 min (o Java sobe numa fração de CPU). O app instalado como PWA abre na hora, porque o site fica em cache no aparelho; só a sincronização espera. O cliente aguarda a API até 90 s.
- **Memória (512 MB):** o heap está limitado (`Dockerfile.free`). Se o serviço reiniciar por falta de memória, os logs mostram `OutOfMemoryError`.
- **Neon:** o banco suspende quando ocioso e a primeira consulta demora alguns segundos. O perfil `free` usa um pool pequeno com conexões de vida curta para não reaproveitar conexão morta.
- **Limites por IP:** dependem de o Render repassar `X-Forwarded-For` por um proxy em faixa privada (ver `README.md` desta pasta). Teste com duas redes diferentes.
- **Safari/iOS:** teste login e sincronização num iPhone.

## Antes de convidar gente
- **Endereço fixo:** o IndexedDB (dados de quem não criou conta) fica preso ao endereço. Se o endereço mudar na migração, esses dados locais se perdem. Duas saídas: (a) registrar um domínio (~R$ 40/ano) e apontá-lo para o serviço do Render (domínio próprio em serviço free, a confirmar), ou (b) avisar os testadores de que a fase grátis é descartável e que devem criar conta, o que sincroniza tudo.
- **Combinado com os testadores:** é um teste, sem garantia de disponibilidade. O Neon free e o Render free não têm backup que valha como tal; faça `pg_dump` periódico (item abaixo).
- Textos de privacidade e termos continuam pendentes (`09-pendencias.md`).

## Backup na fase grátis
```
pg_dump "postgresql://USUARIO:SENHA@HOST/NOME?sslmode=require" | gzip > contador-$(date +%F).sql.gz
```
(`pg_dump` precisa ser de versão igual ou maior que a do servidor.) Guarde fora da sua máquina de trabalho se tiver dados reais.

## Migrar para o plano pago
- **VPS (estratégia principal):** `pg_dump` do Neon, restaurar no Postgres do Compose (`psql`), subir o Compose e trocar o DNS. Contas, contadores e sessões (refresh tokens ficam no banco) continuam. Se `APP_JWT_SECRET` mudar, só os tokens de acesso de 15 min caem e são renovados sozinhos.
- **Render pago:** mude `plan: free` para um plano pago e use um banco pago do Render ou mantenha o Neon.
