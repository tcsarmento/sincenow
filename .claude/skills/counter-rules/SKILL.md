---
name: counter-rules
description: Resumo compacto das regras de cálculo de contadores (data inicial, reset, fuso, TARGET). Carregue em vez de ler 01-regras-de-negocio.md ao mexer no motor de cálculo.
---
# Regras de cálculo (resumo; fonte: 01-regras-de-negocio.md)

- Tipos: CONTINUOUS, RESETTABLE, TARGET.
- "Hoje" = data atual no `timezoneId` do contador (IANA, imutável). Nunca o fuso do dispositivo.
- CONTINUOUS: dias = hoje − `startDate`.
- RESETTABLE: referência = `startDate` até o primeiro RESET; depois, o último RESET (instante convertido para a data no fuso do contador). Editar `startDate` após um reset não muda a contagem.
- TARGET: contagem regressiva por `targetDate`; `startDate` é independente. Meta alcançada → exibe dias após a meta.
- `startDate` futura: proibida em CONTINUOUS/RESETTABLE (validação na aplicação, no fuso do contador).
- Alterar `startDate`: não cria RESET, não toca eventos nem `targetDate`; gera auditoria `START_DATE_CHANGED`; exige `expectedVersion` (409 se divergir).
- Reset: sem retroativo. Online = instante do servidor. Offline = `clientEventAt` (não futuro, tolerância 5 min; posterior ao último RESET e ao `startDate`), `origin=OFFLINE`; falha → CONFLICT. `id` do evento = chave idempotente.
- Exemplo (hoje 15/11/2026): início 01/01/2025 → 683 dias; início 01/03/2025 → 624.
