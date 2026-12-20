# Base do projeto (Nest + config + PlaywrightService) Specification

**Approved**: 2026-12-20 - user: "ok para as recomendações, spec aprovada"

## Problem Statement

O projeto está vazio. As features seguintes (exemplos didáticos, scraper, saídas e API) precisam de uma app NestJS que compile, rode comandos de terminal, leia a configuração do `.env` e abra um navegador Chromium de forma controlada. Sem essa base, cada feature reinventaria o ciclo de vida do navegador e deixaria processos do Chromium abertos.

## Goals

- [ ] `npm run build` termina sem erros e `npm test` passa com os testes desta feature.
- [ ] `npm run cli -- diagnostico` mostra a configuração em uso e a versão do Chromium, e termina sem deixar navegador aberto.
- [ ] Um único `PlaywrightService` reutilizável pelas features 2 a 4, que abre o navegador só quando alguém pede uma página.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Comandos `exemplo <nome>` | Feature 2 (exemplos didáticos) |
| ScraperService, alvos, ExcelService, BancoService, TypeORM/SQLite | Feature 3 (scraper + saídas) |
| Endpoints HTTP (`GET /itens`, `POST /coletas/:alvo`) e README completo | Feature 4 (API + README) |
| Uso de `SAIDA` e `DB_PATH` | Lidos e validados aqui; quem usa é a feature 3 |
| Servidor HTTP (`src/main.ts`) | Q4: criado na feature 4, junto com as rotas; esta feature tem só a CLI |
| Outros navegadores (Firefox, WebKit) | O pedido cita só `npx playwright install chromium` |

---

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | Deixar um processo do Chromium aberto depois que o comando termina, inclusive quando o comando falha | BASE-07, BASE-11 |
| N2 | Rodar com um valor inválido no `.env` trocado em silêncio por um padrão | BASE-03 |
| N3 | Abrir dois navegadores quando duas páginas são pedidas ao mesmo tempo | BASE-06 |

## External behavior

| Behavior relied on | Verified by | Evidence |
| --- | --- | --- |
| `CommandFactory.run` (nest-commander 3.21.0) chama `app.close()` num `finally`, então os `onModuleDestroy` rodam também quando o comando lança erro | sandbox | 2026-12-20: lido `node_modules/nest-commander/src/command.factory.js` instalado no scratchpad: `try { await this.runApplication(app); } finally { await app.close(); }` |
| nest-commander 3.21.0 aceita NestJS 12 como peer | doc | 2026-12-20: `npm view nest-commander peerDependencies` → `@nestjs/core: ... \|\| ^12.0.0` |
| Sem o Chromium baixado, `chromium.launch()` (playwright 1.66.1) rejeita com mensagem que começa com `browserType.launch: Executable doesn't exist at` | sandbox | 2026-12-20: `chromium.launch()` neste PC, sem `~/.cache/ms-playwright`, devolveu exatamente esse texto |
| `chromium.launch({ headless, slowMo })`, `browser.newContext()`, `context.newPage()`, `page.setDefaultTimeout(ms)` e `browser.version()` existem com esse comportamento | doc | https://playwright.dev/docs/api/class-browsertype#browser-type-launch, https://playwright.dev/docs/api/class-page#page-set-default-timeout |

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |

**Open questions:** none - all resolved or logged above.

## Answers

- Q2 valores padrão (`HEADLESS=true`, `SLOW_MO=0`, `TIMEOUT=30000`, `SAIDA=ambos`, `DB_PATH=data/coletas.sqlite`): "Sim" - criteria BASE-01
- Q1 valor inválido no `.env` (recomendado: falhar na inicialização nomeando variável e valor): "ok para as recomendações, spec aprovada" - criteria BASE-03
- Q3 incluir o comando `diagnostico` como prova da base (recomendado: sim): "ok para as recomendações, spec aprovada" - criteria BASE-10, BASE-11, BASE-12
- Q4 servidor HTTP `src/main.ts` só na feature 4 (recomendado: sim): "ok para as recomendações, spec aprovada" - Out of Scope


## User Stories

### P1: Configuração tipada a partir do `.env` ⭐ MVP

**User Story**: Como dev do projeto, quero que HEADLESS, SLOW_MO, TIMEOUT, SAIDA e DB_PATH venham do `.env` com padrões e validação, para mudar o comportamento do navegador sem mexer em código.

**Why P1**: O PlaywrightService e as features 2 a 4 leem esses valores.

**Acceptance Criteria**:

1. **BASE-01** WHEN a app inicia sem nenhuma dessas variáveis definidas THEN the system SHALL usar `HEADLESS=true`, `SLOW_MO=0`, `TIMEOUT=30000`, `SAIDA=ambos` e `DB_PATH=data/coletas.sqlite`.
2. **BASE-02** WHEN o ambiente define `HEADLESS=false`, `SLOW_MO=250`, `TIMEOUT=10000`, `SAIDA=excel` e `DB_PATH=tmp/x.sqlite` THEN the system SHALL expor exatamente esses valores, com `HEADLESS` como booleano e `SLOW_MO`/`TIMEOUT` como números.
3. **BASE-03** IF `HEADLESS` não for `true` nem `false`, ou `SLOW_MO` não for inteiro ≥ 0, ou `TIMEOUT` não for inteiro > 0, ou `SAIDA` não for `excel`, `db` ou `ambos` THEN the system SHALL falhar na inicialização com uma mensagem que contém o nome da variável e o valor recebido.

**Independent Test**: Jest monta o módulo de config com variáveis de ambiente controladas e confere os valores e o erro.

---

### P1: PlaywrightService com navegador sob demanda ⭐ MVP

**User Story**: Como feature que precisa de uma página, quero pedir `novaPagina()` ao PlaywrightService e não me preocupar em abrir ou fechar o navegador.

**Why P1**: Exemplos, scraper e API dependem dele.

**Acceptance Criteria**:

1. **BASE-04** WHILE nenhuma página foi pedida the PlaywrightService SHALL não ter navegador aberto.
2. **BASE-05** WHEN a primeira página é pedida THEN the PlaywrightService SHALL abrir o Chromium com `headless` e `slowMo` da config e devolver uma página, num contexto novo, cujo timeout padrão é o `TIMEOUT` da config.
3. **BASE-06** WHEN duas páginas são pedidas ao mesmo tempo, antes de o navegador terminar de abrir THEN the PlaywrightService SHALL abrir um único navegador e devolver as duas páginas a partir dele.
4. **BASE-07** WHEN o módulo é destruído (`onModuleDestroy`) com o navegador aberto THEN the PlaywrightService SHALL fechar o navegador, de modo que `isConnected()` passe a ser `false`.
5. **BASE-08** WHEN o módulo é destruído sem nenhuma página ter sido pedida THEN the PlaywrightService SHALL terminar sem erro e sem abrir navegador.
6. **BASE-09** IF o Chromium não estiver instalado THEN the PlaywrightService SHALL rejeitar com uma mensagem que contém `npx playwright install chromium`.

**Independent Test**: Jest com o Chromium real e `page.setContent()` (sem internet); BASE-09 roda com `PLAYWRIGHT_BROWSERS_PATH` apontando para uma pasta vazia.

---

### P1: Comando `diagnostico` na CLI ⭐ MVP

**User Story**: Como dev, quero rodar `npm run cli -- diagnostico` para ver que a CLI, a config e o navegador estão funcionando.

**Why P1**: Prova a base de ponta a ponta e é o molde dos comandos das features 2 e 3.

**Acceptance Criteria**:

1. **BASE-10** WHEN o usuário roda `npm run cli -- diagnostico` THEN the system SHALL imprimir os valores de `HEADLESS`, `SLOW_MO`, `TIMEOUT`, `SAIDA` e `DB_PATH` em uso e a versão do Chromium, e terminar com código de saída 0.
2. **BASE-11** WHEN o comando `diagnostico` termina, com sucesso ou com erro THEN the system SHALL ter fechado o navegador antes de o processo sair.
3. **BASE-12** IF o comando `diagnostico` falhar THEN the system SHALL imprimir a mensagem do erro e terminar com código de saída 1.

**Independent Test**: Jest roda o comando pelo `CommandTestFactory` do nest-commander e confere a saída e o navegador fechado; o código de saída é conferido rodando `npm run cli -- diagnostico` de verdade.

---

## Sources

- Pedido do usuário colado no chat em 2026-12-20: stack (Node 20+, TypeScript, NestJS atual, `playwright`, nest-commander com `src/cli.ts` e `CommandFactory.run`, @nestjs/config com `.env`, Jest), "PlaywrightService: abre o navegador sob demanda e fecha no onModuleDestroy", "Config no .env: HEADLESS, SLOW_MO, TIMEOUT, SAIDA, DB_PATH", "Comente o código em português, explicando o porquê", "Ao fim de cada tarefa, me explique em poucas linhas o que foi feito e qual conceito ela ensina", "Não implemente nada antes de eu aprovar a spec de cada feature"; divisão sugerida "1) base do projeto Nest + config + PlaywrightService".
