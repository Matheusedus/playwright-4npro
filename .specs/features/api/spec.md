# API HTTP e README Specification

**Approved**: 2026-12-20 - user: "spec aprovada" (API-19 acrescentado depois da revisão, aprovado com "ok para as recomendações, tarefas aprovadas")

## Problem Statement

O scraper da feature 3 só roda pelo terminal. Falta expor o que foi coletado e disparar coletas por HTTP, que é como outro sistema (um front, um job) usaria o projeto, e um README em português que ensine o Playwright, explique os conceitos do Nest usados e sirva de roteiro para apresentar o projeto no teste técnico.

## Goals

- [ ] `npm run start` sobe a API; `GET /itens?alvo=livros` devolve os mesmos 40 livros que `coletar livros --paginas=2` gravou.
- [ ] `POST /coletas/livros` dispara uma coleta e devolve o resumo em JSON, com os mesmos números da CLI.
- [ ] O README permite instalar, rodar os exemplos na ordem, criar um alvo novo e apresentar o projeto, sem citar comando que não existe.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Autenticação e limite de requisições | Q8: projeto local de estudo, ouvindo só em `localhost` |
| Swagger / OpenAPI em `/docs` | Q9: o README traz os `curl` de exemplo |
| Coleta assíncrona (202 + fila + consulta de status) | Q5: a coleta é síncrona; fila é muito para um projeto de estudo |
| Apagar itens pela API (`DELETE`) | Não pedido; o soft delete (`deletado_em`) já ficou fora na feature 3 |
| HTTPS, CORS, deploy | A API ouve só em `localhost` |
| Um segundo alvo real | Fora desde a feature 3; a API lista os alvos de `ALVOS` |

---

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | Ficar um Chromium aberto depois que o servidor para | API-18 |
| N2 | `GET /itens` mostrar itens de outro alvo | API-05 |
| N3 | Uma requisição inválida abrir o navegador | API-13, API-14, API-19 |

## External behavior

| Behavior relied on | Verified by | Evidence |
| --- | --- | --- |
| `@nestjs/platform-express` 12.7.3 aceita `@nestjs/core` e `@nestjs/common` ^12 (o projeto usa 12.7.3) | doc | 2026-12-20: `npm view @nestjs/platform-express version peerDependencies` |
| `app.enableShutdownHooks()` faz o Nest chamar `onModuleDestroy`/`onApplicationShutdown` ao receber SIGINT/SIGTERM; sem ele os hooks não rodam no sinal | doc | https://docs.nestjs.com/fundamentals/lifecycle-events#application-shutdown |
| O comportamento de books.toscrape.com que a coleta usa | sandbox | Já verificado na feature 3 (`.specs/features/scraper/spec.md`, External behavior) |

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |

**Open questions:** none - all resolved or logged above.

## Answers

- Q1 `npm run start` com `src/main.ts`, `PORT` do `.env` (padrão 3000), ouvindo só em `localhost`, Ctrl+C fecha Chromium e banco (recomendado): "ok para as recomendações" - criteria API-01, API-02, API-18
- Q2 `GET /itens?alvo=` devolve `{ alvo, total, itens }`, itens em snake_case como o banco, sem `hash`, ordenados por `id` (recomendado): "ok para as recomendações" - criteria API-03, API-04, API-05
- Q3 sem `?alvo=` 400 com a lista; alvo inexistente 404 com a lista; alvo sem dados 200 com `itens: []` (recomendado): "ok para as recomendações" - criteria API-06, API-07, API-08
- Q4 paginação com `?limite=` (padrão 100, máx. 1000) e `?offset=` (padrão 0), `total` conta tudo (recomendado): "ok para as recomendações" - criteria API-09, API-10
- Q5 `POST /coletas/:alvo` síncrono, corpo opcional `{ paginas, saida }` com as regras e padrões da CLI (recomendado): "ok para as recomendações" - criteria API-11, API-12, API-13, Out of Scope
- Q6 201 sucesso; 400 entrada inválida; 404 alvo inexistente; 502 com o resumo quando a coleta ou uma saída falha (recomendado): "ok para as recomendações" - criteria API-11, API-13, API-14, API-15
- Q7 409 para um 2º POST do mesmo alvo enquanto o 1º roda; alvos diferentes rodam juntos (recomendado): "ok para as recomendações" - criteria API-16, API-17
- Q8 sem autenticação (recomendado): "ok para as recomendações" - Out of Scope
- Q9 sem Swagger; `curl` de exemplo no README (recomendado): "ok para as recomendações" - criteria DOC-01, Out of Scope
- Q10 README com as seções do pedido, e teste que confere que os comandos citados existem (recomendado): "ok para as recomendações" - criteria DOC-01, DOC-02, DOC-03
- Q11 o que nunca pode acontecer: Chromium aberto depois de parar o servidor, `GET` com itens de outro alvo, requisição inválida abrindo o navegador (recomendado): "ok para as recomendações" - criteria API-18, API-05, API-13, API-14
- Q12 (revisão R5) corpo do POST, quando vier, só como objeto JSON com `paginas` e/ou `saida`; outra coisa dá 400 antes do navegador; corpo vazio continua valendo (recomendado): "ok para as recomendações, tarefas aprovadas" - criteria API-19


## User Stories

### P1: Consultar os itens coletados ⭐ MVP

**User Story**: Como dev, quero `GET /itens?alvo=livros` para ver por HTTP o que o scraper gravou no SQLite.

**Why P1**: É o critério de aceite geral: "GET /itens?alvo=livros devolve os mesmos 40".

**Acceptance Criteria**:

1. **API-01** WHEN o usuário roda `npm run start` THEN the system SHALL atender HTTP em `127.0.0.1` na porta `PORT` do `.env` (3000 quando ausente) e imprimir `API em http://localhost:<PORT>`.
2. **API-02** IF `PORT` não for um inteiro de 1 a 65535 THEN the system SHALL falhar na inicialização com `PORT: valor inválido "<valor>" (esperado: inteiro de 1 a 65535)`, no formato das outras variáveis do `.env`, e sair com código 1.
3. **API-03** WHEN chega `GET /itens?alvo=livros` THEN the system SHALL responder 200 com `{ "alvo": "livros", "total": <n>, "itens": [...] }`, cada item com `id`, `alvo`, `url_origem`, `dados`, `criado_em` e `atualizado_em` (datas em ISO 8601), sem `hash`, em ordem crescente de `id`.
4. **API-04** WHEN `coletar livros --paginas=2` gravou 40 livros THEN `GET /itens?alvo=livros` SHALL devolver `total` 40 e os mesmos 40 `dados.link` que estão no banco.
5. **API-05** The system SHALL devolver em `GET /itens?alvo=<x>` apenas itens cujo `alvo` é `<x>`, mesmo com itens de outros alvos no banco.
6. **API-06** IF `GET /itens` chega sem `?alvo=` (ou vazio) THEN the system SHALL responder 400 com `{ "mensagem": "Informe ?alvo=. Alvos disponíveis: livros" }`.
7. **API-07** IF `?alvo=` não é um alvo de `ALVOS` THEN the system SHALL responder 404 com `{ "mensagem": "Alvo desconhecido: \"<x>\". Alvos disponíveis: livros" }`.
8. **API-08** WHEN o alvo existe mas nada foi coletado dele THEN the system SHALL responder 200 com `total` 0 e `itens` `[]`.
9. **API-09** WHERE `?limite=` e/ou `?offset=` são informados THEN the system SHALL devolver no máximo `limite` itens a partir da posição `offset` (padrões 100 e 0), com `total` contando todos os itens do alvo.
10. **API-10** IF `limite` não for um inteiro de 1 a 1000 ou `offset` não for um inteiro maior ou igual a 0 THEN the system SHALL responder 400 com `{ "mensagem": "limite inválido: \"<x>\" (use um inteiro de 1 a 1000)" }` ou `{ "mensagem": "offset inválido: \"<x>\" (use um inteiro maior ou igual a 0)" }`.

**Independent Test**: com o banco preenchido pela CLI, `curl 'http://localhost:3000/itens?alvo=livros'` devolve `total: 40`.

---

### P1: Disparar uma coleta por HTTP ⭐ MVP

**User Story**: Como dev, quero `POST /coletas/livros` para rodar uma coleta sem abrir o terminal e receber o resumo em JSON.

**Why P1**: Está no pedido (`POST /coletas/:alvo`) e mostra o mesmo serviço usado por dois pontos de entrada (CLI e HTTP).

**Acceptance Criteria**:

1. **API-11** WHEN chega `POST /coletas/livros` com o corpo `{ "paginas": 2, "saida": "ambos" }` THEN the system SHALL coletar e responder 201 com `{ "alvo": "livros", "paginas_lidas": 2, "itens_coletados": 40, "banco": { "novos": <n>, "atualizados": <n>, "ignorados": <n>, "caminho": "<DB_PATH>" }, "excel": { "caminho": "exports/livros_<data_hora>.xlsx" }, "duracao_s": <número> }`; `banco` só aparece quando a saída inclui o banco e `excel` só quando inclui o Excel.
2. **API-12** WHEN o `POST` chega sem corpo ou com `{}` THEN the system SHALL coletar 1 página e usar a `SAIDA` do `.env`.
3. **API-13** IF `paginas` ou `saida` do corpo forem inválidos THEN the system SHALL responder 400 com a mesma mensagem da CLI (`--paginas inválido: "<x>" (use um inteiro de 1 a 50)`, `--saida inválida: "<x>" (use excel, db ou ambos)`), sem abrir o navegador.
4. **API-14** IF `:alvo` não é um alvo de `ALVOS` THEN the system SHALL responder 404 com `{ "mensagem": "Alvo desconhecido: \"<x>\". Alvos disponíveis: livros" }`, sem abrir o navegador.
5. **API-15** IF a coleta parou no meio ou uma saída falhou THEN the system SHALL responder 502 com o resumo do que foi salvo, incluindo `"erro": { "url": "<url>", "mensagem": "<motivo>" }` quando a coleta parou e `{ "falhou": "<motivo>" }` no lugar de `banco` ou `excel` quando aquela saída falhou.
6. **API-16** WHILE uma coleta de um alvo está em andamento, WHEN chega outro `POST /coletas/` do mesmo alvo THEN the system SHALL responder 409 com `{ "mensagem": "Já existe uma coleta de livros em andamento" }`, sem abrir outra página.
7. **API-17** WHEN uma coleta de um alvo termina, com sucesso ou falha THEN the system SHALL aceitar um novo `POST` desse alvo.
8. **API-19** IF o corpo do `POST /coletas/:alvo` não é vazio e não é um objeto JSON (`Content-Type: application/json`) só com as chaves `paginas` e/ou `saida` THEN the system SHALL responder 400 com `{ "mensagem": "Corpo inválido: envie um objeto JSON com paginas e/ou saida (recebido: <resumo>)" }`, sem abrir o navegador.

**Independent Test**: `curl -X POST http://localhost:3000/coletas/livros -H 'Content-Type: application/json' -d '{"paginas":2,"saida":"db"}'` devolve 201 e `itens_coletados: 40`.

---

### P1: Parar o servidor sem deixar nada aberto ⭐ MVP

**User Story**: Como dev, quero que Ctrl+C no `npm run start` feche o Chromium e o banco.

**Why P1**: É o N1; um Chromium órfão fica consumindo memória a cada vez que o servidor sobe.

**Acceptance Criteria**:

1. **API-18** WHEN o servidor recebe SIGINT ou SIGTERM THEN the system SHALL rodar os hooks de encerramento (fechar o Chromium, se aberto, e a conexão do banco, se aberta) e sair com código 0 em até 10 s.

**Independent Test**: subir o servidor, fazer um `POST /coletas/livros`, Ctrl+C, e nenhum processo `ms-playwright` sobra.

---

### P2: README em português

**User Story**: Como candidato, quero um README que me ensine o Playwright e me dê um roteiro para apresentar o projeto.

**Why P2**: O código roda sem ele, mas é o objetivo secundário do pedido ("um projeto bem organizado para apresentar").

**Acceptance Criteria**:

1. **DOC-01** The system SHALL ter um `README.md` em português com as seções: Instalação (com `npx playwright install chromium`), O que é o Playwright e para que serve (testes E2E, scraping de páginas montadas por JavaScript, automação), Conceitos do Playwright (browser, context, page, locator, auto-wait, headless), Conceitos do Nest usados (módulo, provider, injeção de dependência, lifecycle hooks), Exemplos na ordem sugerida, Scraper e saídas, API (com um `curl` de cada rota), Como criar um alvo novo, Roteiro de apresentação.
2. **DOC-02** The system SHALL citar no README apenas scripts `npm run <x>` que existem no `package.json`, apenas `exemplo <nome>` que existem nos exemplos e apenas variáveis de ambiente que existem no `.env.example`.
3. **DOC-03** The system SHALL citar no README, na seção "Como criar um alvo novo", apenas arquivos que existem no repositório.

**Independent Test**: um teste Jest lê o README e confere as seções e cada comando, exemplo, variável e arquivo citado.

---

## Sources

- Pedido do usuário (colado no início da conversa): "API: GET /itens?alvo= e POST /coletas/:alvo", "README.md em português com: instalação (incluindo `npx playwright install chromium`), o que é o Playwright e para que serve (testes E2E, scraping de páginas com JS, automação), browser/context/page/locator, auto-wait, headless, os conceitos de Nest usados (módulo, provider, injeção de dependência, lifecycle hooks), ordem sugerida dos exemplos, como criar um alvo novo e um roteiro do que explicar se eu precisar apresentar o projeto", "GET /itens?alvo=livros devolve os mesmos 40".
- `.specs/STATE.md` AD-002 - snake_case nas colunas, que a API mantém nas respostas (Q2).
