# Alternativa: deploy no Render

A estratégia principal continua sendo o VPS (`../README.md`). Este é o plano B, com menos manutenção e custo maior.

> Para começar de graça (validação), veja `README.free.md`: um serviço só, porque site e API em serviços separados do `onrender.com` não compartilham cookies.

**Estado:** `render.yaml` escrito de memória e **não validado nem aplicado**. Os preços e os nomes de planos abaixo também são de memória: confira no Render.

## Arquitetura
| Peça | No Render | Custo aproximado |
|---|---|---|
| Site (PWA) | Static Site em `app.SEUDOMINIO.COM` | grátis |
| API | Web Service (Docker) em `api.SEUDOMINIO.COM` | ~US$ 7/mês (plano de entrada) |
| Banco | Render Postgres | ~US$ 6/mês (plano de entrada) |
| E-mail | SMTP do provedor escolhido | plano gratuito |

Total estimado: **~US$ 13 a 15/mês**, contra ~US$ 6 a 8 no VPS.

Site e API ficam em **subdomínios do mesmo site**, então os cookies de sessão (`SameSite=Lax`) funcionam entre eles e o backend responde por CORS com cookies (`APP_ALLOWED_ORIGIN`). O site chama a API pelo endereço absoluto de `VITE_API_URL`. Não usamos o *rewrite* do Render como proxy porque a documentação não garante o comportamento com cookies e IP do cliente.

## Passo a passo
1. Colocar o projeto num repositório **privado** no GitHub (ainda não existe repositório Git).
2. Ter o domínio e o provedor de e-mail prontos (SPF e DKIM configurados).
3. Em `render.yaml`, trocar `SEUDOMINIO.COM`; conferir os nomes dos planos e a região.
4. No Render: *New → Blueprint* → escolher o repositório. Preencher os segredos pedidos (`SPRING_MAIL_*`).
5. Em cada serviço, *Settings → Custom Domains*: `api.SEUDOMINIO.COM` no serviço da API e `app.SEUDOMINIO.COM` no site. No DNS, criar os registros `CNAME` indicados. O HTTPS é automático.
6. Abrir `https://app.SEUDOMINIO.COM`, criar conta, confirmar o e-mail e sincronizar.

## O que checar no primeiro deploy (riscos conhecidos)
- **IP do cliente atrás do Render.** O backend lê `X-Forwarded-For` só de proxies em faixas privadas. Se o Render conectar por outra faixa, todos os usuários pareceriam ter o mesmo IP, e os limites de cadastro e login valeriam para todos juntos. Teste: faça cadastros de duas redes diferentes (Wi-Fi e dados móveis) e veja se um bloqueio afeta o outro. Se afetar, ajuste os proxies confiáveis do Tomcat; **não** confie em qualquer origem, porque isso permitiria forjar o IP.
- **Memória do plano de entrada (512 MB).** O Java é pesado; se o serviço reiniciar por falta de memória, suba de plano.
- **Safari/iOS** com cookies entre subdomínios: teste o login e a sincronização em um iPhone.
- **SMTP.** Pelo que me lembro, o Render bloqueia portas SMTP em serviços gratuitos; no plano pago deve funcionar, mas confirme. Se estiver bloqueado, o envio precisa passar para a API HTTP do provedor.
- **Backups.** Os planos pagos de Postgres têm backups gerenciados; confira a retenção em relação aos 30 dias que a política de privacidade promete.
- **Banco gratuito:** não usar, expira em 30 dias e não tem backup.

## Diferenças em relação ao VPS
- Sem Caddy: a CSP e os cabeçalhos do site vêm do bloco `headers` do `render.yaml`.
- Sem `docker-compose.yml`, `server-setup.sh` e `backup.sh` (o Render cuida de servidor, HTTPS e backup do banco).
- Deploy a cada `git push`, sem acesso ao servidor.
