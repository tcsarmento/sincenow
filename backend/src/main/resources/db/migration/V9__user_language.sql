-- RN030: idioma da conta. Contas existentes ficam em pt-BR (o que já recebem); valores validados na aplicação.
ALTER TABLE users ADD COLUMN language VARCHAR(5) NOT NULL DEFAULT 'pt-BR';
