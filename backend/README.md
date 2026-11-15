# Backend

Java 21, Spring Boot 3.5, Flyway, PostgreSQL, JDBC (`JdbcClient`). API em `/api/v1`.

## Comandos (use sempre `./mvn.sh`)
- `./mvn.sh test` — 49 testes (PostgreSQL embutido, sem Docker)
- `./mvn.sh spring-boot:test-run` — sobe a API em http://localhost:8080 com PostgreSQL embutido (dados em `.dev-data/`, persistem). Os links de verificação e de recuperação de senha aparecem no log (`[DEV MAIL]`).
- Produção: variáveis `SPRING_DATASOURCE_URL/USERNAME/PASSWORD`, `APP_JWT_SECRET` (≥ 32 caracteres), `APP_ALLOWED_ORIGIN`, `APP_URL`, `APP_COOKIE_SECURE=true`, `APP_MAIL_FROM` e `SPRING_MAIL_HOST/PORT/USERNAME/PASSWORD` (o modo de e-mail padrão é SMTP; `APP_MAIL_MODE=log` só em desenvolvimento).

`mvn.sh` existe porque o Maven desta máquina tem um `settings.xml` global com repositórios que quebram o build (java.net com erro de certificado e intranet) e o JDK do sdkman não confia nos certificados do Maven Central. O script desativa o perfil `cadastro` e usa o truststore do sistema. Nada global foi alterado.

## Endpoints
| Área | Endpoints |
|---|---|
| Auth (públicos) | `POST /auth/register`, `/login`, `/refresh`, `/logout`, `/forgot-password`, `/reset-password`, `/verify-email` |
| Auth (logado) | `POST /auth/resend-verification` |
| Usuário | `GET /users/me`, `GET /users/me/export`, `DELETE /users/me` |
| Contadores* | `GET/POST /counters`, `GET/PATCH/DELETE /counters/{id}`, `PATCH /counters/{id}/start-date`, `POST /counters/{id}/reset`, `GET /counters/{id}/events`, `GET /counters/{id}/audit` |
| Sync* | `POST /sync/events` (eventos de reset e mudanças de data inicial feitos offline) |

\* exigem e-mail verificado.

Toda requisição que altera dados precisa do cabeçalho `X-Requested-With: contador` (proteção CSRF). A sessão vai em cookies HttpOnly (`access_token`, `refresh_token`).

## Estrutura
- `auth/` cadastro, login, tokens, recuperação de senha, e-mails (`MailSender`)
- `counter/` cálculo (`CounterCalculator`), serviço, sync e controllers
- `user/` perfil, exportação e exclusão de conta
- `config/` segurança (filtros, CORS, cabeçalhos) e propriedades
- `common/` erros, rate limit, utilitários de banco
- `src/main/resources/db/migration/` V1 a V6 (Flyway)

## Ainda não existe
Provedor de e-mail escolhido e testado (o envio por SMTP existe), execução do Dockerfile/Compose (ver `../deploy`), lista grande de senhas comuns, o cliente de sincronização no frontend.
