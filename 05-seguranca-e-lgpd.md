# 05 — Segurança e LGPD

As regras detalhadas estão em 01 (RN018 a RN027). Este arquivo é o checklist.

## Segurança
- [ ] Argon2id, senha 10 a 128 caracteres, bloqueio das mais comuns
- [ ] Access token 15 min; refresh 30 dias rotacionado; revogação no logout e na exclusão
- [ ] Cookie HttpOnly, Secure, SameSite=Lax; sem token em localStorage
- [ ] Proteção CSRF por cabeçalho customizado
- [ ] Limites de requisição (login, cadastro, forgot-password, sync)
- [ ] Respostas idênticas em login e forgot-password
- [ ] Verificação de e-mail antes de sincronizar
- [ ] HTTPS, HSTS, CSP, CORS restrito, demais cabeçalhos
- [ ] Autorização por dono em todos os endpoints (404 para recurso alheio), incluindo `/sync`
- [ ] Validação de payload e limites no sync
- [ ] Logs sem senha, token ou e-mail em claro
- [ ] Segredos em variáveis de ambiente
- [ ] Varredura de dependências e de segredos no CI
- [ ] Tokens armazenados apenas como hash
- [ ] Porta do banco não exposta

## LGPD e privacidade
- Dados tratados: e-mail, hash de senha, contadores e histórico.
- Nomes de contadores podem ser sensíveis; sem analytics de terceiros, disco criptografado, logs mínimos.
- Direitos: acesso e portabilidade (`GET /users/me/export`), exclusão (`DELETE /users/me`), correção (edição no app).
- Retenção: backups e logs por no máximo 30 dias; a política informa que dados excluídos podem permanecer em backups até esse prazo.
- Dados locais no IndexedDB não são criptografados; o aviso de exclusão informa isso.
- Pendente: política de privacidade e termos de uso (LGP-001), contato para solicitações do titular e procedimento de incidente.
