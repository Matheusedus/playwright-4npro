# Exemplos didáticos Specification

**Approved**: 2026-12-20 - user: "ok para as recomendações, spec aprovada"

## Problem Statement

O objetivo principal do projeto é aprender o Playwright. Um scraper completo mistura muitos conceitos de uma vez; cada exemplo aqui isola um só (abrir o navegador, ler textos, clicar e paginar, preencher formulário, página montada por JavaScript) num comando que roda sozinho e mostra o resultado no terminal.

## Goals

- [ ] `npm run cli -- exemplo <nome>` roda cada um dos 5 exemplos e mostra o resultado esperado.
- [ ] Cada exemplo ensina um conceito, citado no código e na saída.
- [ ] Os testes dos exemplos rodam sem internet.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Salvar resultados em Excel ou SQLite | Feature 3 (scraper + saídas) |
| Mais de 2 páginas no `clicar-paginar` | O conceito é um clique e a espera da URL; paginar tudo é o scraper da feature 3 |
| README e roteiro de apresentação | Feature 4 |
| Outros sites além de books.toscrape.com e quotes.toscrape.com | O pedido cita só esses dois sites de treino |

---

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | Deixar um Chromium aberto depois de um exemplo, inclusive quando o site não responde | EX-12 |
| N2 | Um exemplo que falhou terminar com código 0, como se tivesse dado certo | EX-08, EX-11, EX-12 |

## External behavior

| Behavior relied on | Verified by | Evidence |
| --- | --- | --- |
| `https://books.toscrape.com/` tem o título `All products - Books to Scrape - Sandbox` (com uma barra vertical no lugar do 1º hífen; ver EX-03) e 20 `article.product_pod` por página | sandbox | 2026-12-20: sonda com Playwright 1.66.1 |
| Em `article.product_pod h3 a`, o texto vem cortado e o atributo `title` traz o título inteiro (1º livro: texto `A Light in the ...`, title `A Light in the Attic`); o preço está em `.price_color` (`£51.77`) | sandbox | 2026-12-20: sonda |
| `li.next a` na página 1 aponta para `catalogue/page-2.html`; depois do clique a URL é `https://books.toscrape.com/catalogue/page-2.html`, `li.current` mostra `Page 2 of 50` e o 1º livro é `In Her Wake` | sandbox | 2026-12-20: sonda |
| `https://quotes.toscrape.com/login` tem `#username`, `#password` e `input[type=submit]`; com qualquer usuário e senha não vazios redireciona para `https://quotes.toscrape.com/` com o link `Logout`; com usuário vazio fica em `/login` e mostra `Error while logging in: please, provide your username.` | sandbox | 2026-12-20: sonda |
| `fetch('https://quotes.toscrape.com/js/')` devolve HTML sem nenhum `class="quote"` (as citações vêm num `var data` dentro de `<script>`); no Playwright a página monta 10 `.quote`, a 1ª de `Albert Einstein` | sandbox | 2026-12-20: sonda (Node 24 `fetch` e Playwright) |

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |

**Open questions:** none - all resolved or logged above.

## Answers

- Q1 print do `navegar` em `prints/navegar.png`, página inteira, sobrescrito (recomendado): "ok para as recomendações, spec aprovada" - criteria EX-04
- Q2 `navegar` usa a API direta `chromium.launch` → `newContext` → `newPage`; os outros usam o `PlaywrightService` (recomendado): "ok para as recomendações, spec aprovada" - criteria EX-05
- Q3 headless/com janela pela variável `HEADLESS`, sem flag nova (recomendado): "ok para as recomendações, spec aprovada" - criteria EX-05
- Q4 usuário e senha fixos `estudante` / `123456`, sem flags (recomendado): "ok para as recomendações, spec aprovada" - criteria EX-08, EX-13
- Q5 cada exemplo termina com a linha `Conceito: <frase>` (recomendado): "ok para as recomendações, spec aprovada" - criteria EX-02
- Q6 testes sem internet com `page.route()` e HTML salvo em `test/fixtures/`; sites reais como check à parte (recomendado): "ok para as recomendações, spec aprovada" - criteria EX-14
- Q7 `prints/` no `.gitignore` (recomendado): "ok para as recomendações, spec aprovada" - criteria EX-15


## User Stories

### P1: Comando `exemplo` ⭐ MVP

**User Story**: Como estudante, quero rodar `npm run cli -- exemplo <nome>` para ver um conceito do Playwright funcionando de cada vez.

**Why P1**: É a porta de entrada dos 5 exemplos.

**Acceptance Criteria**:

1. **EX-01** IF o nome do exemplo estiver ausente ou não for `navegar`, `ler-textos`, `clicar-paginar`, `login` ou `conteudo-js` THEN the system SHALL imprimir a lista desses 5 nomes e terminar com código de saída 1.
2. **EX-02** WHEN um exemplo termina com sucesso THEN the system SHALL imprimir como última linha `Conceito: <frase do exemplo>` e terminar com código de saída 0.

**Independent Test**: rodar `npm run cli -- exemplo xyz` e ver a lista com código 1.

---

### P1: `navegar` ⭐ MVP

**User Story**: Como estudante, quero ver os três níveis do Playwright (browser, context, page) e a diferença entre headless e com janela.

**Acceptance Criteria**:

1. **EX-03** WHEN o usuário roda `exemplo navegar` THEN the system SHALL abrir `https://books.toscrape.com/` e imprimir o título da página (`All products | Books to Scrape - Sandbox`).
2. **EX-04** WHEN o usuário roda `exemplo navegar` THEN the system SHALL salvar um print da página inteira em `prints/navegar.png`, criando a pasta se ela não existir, e imprimir esse caminho.
3. **EX-05** WHEN o usuário roda `exemplo navegar` THEN the system SHALL imprimir, na ordem, uma linha para o browser aberto (com o modo: `headless` ou `com janela`, conforme `HEADLESS`), uma para o contexto criado e uma para a página aberta.

**Independent Test**: rodar `exemplo navegar` e abrir `prints/navegar.png`.

---

### P1: `ler-textos` ⭐ MVP

**User Story**: Como estudante, quero ler vários elementos de uma vez e ver a diferença entre o texto visível e um atributo.

**Acceptance Criteria**:

1. **EX-06** WHEN o usuário roda `exemplo ler-textos` THEN the system SHALL imprimir os 20 livros da 1ª página de `https://books.toscrape.com/`, cada um com o texto do link (lido com `allTextContents()`, que pode vir cortado, ex.: `A Light in the ...`), o título completo (lido com `getAttribute('title')`, ex.: `A Light in the Attic`) e o preço (ex.: `£51.77`).

**Independent Test**: ver na saída a 1ª linha com `A Light in the ...`, `A Light in the Attic` e `£51.77`.

---

### P1: `clicar-paginar` ⭐ MVP

**User Story**: Como estudante, quero clicar num link e esperar a próxima página sem `sleep`, para entender locators e auto-wait.

**Acceptance Criteria**:

1. **EX-07** WHEN o usuário roda `exemplo clicar-paginar` THEN the system SHALL clicar em `li.next a` na 1ª página, esperar a URL com `waitForURL()` e imprimir a URL `https://books.toscrape.com/catalogue/page-2.html`, o texto `Page 2 of 50` e o título do 1º livro da página 2 (`In Her Wake`).

**Independent Test**: ver as três informações na saída.

---

### P1: `login` ⭐ MVP

**User Story**: Como estudante, quero preencher e enviar um formulário e conferir o resultado na tela.

**Acceptance Criteria**:

1. **EX-08** WHEN o usuário roda `exemplo login` THEN the system SHALL preencher `#username` e `#password` com `fill()`, enviar com `click()` e, quando o link `Logout` aparecer, imprimir `Login OK` e a URL depois do login (`https://quotes.toscrape.com/`).
2. **EX-09** IF o link `Logout` não aparecer até o `TIMEOUT` THEN the system SHALL imprimir `Login falhou` seguido da mensagem de erro que a página mostrar e terminar com código de saída 1.

3. **EX-13** The system SHALL preencher o login com o usuário `estudante` e a senha `123456`.

**Independent Test**: ver `Login OK` na saída.

---

### P1: `conteudo-js` ⭐ MVP

**User Story**: Como estudante, quero ver por que um `fetch()` não basta numa página montada por JavaScript.

**Acceptance Criteria**:

1. **EX-10** WHEN o usuário roda `exemplo conteudo-js` THEN the system SHALL buscar `https://quotes.toscrape.com/js/` com `fetch()` e com o Playwright e imprimir a quantidade de citações encontradas em cada um (`fetch(): 0`, `Playwright: 10`) e a 1ª citação com o autor.

**Independent Test**: ver `fetch(): 0` e `Playwright: 10` na saída.

---

### P1: Falha de rede

**User Story**: Como estudante sem internet, quero uma mensagem clara em vez de um stack trace.

**Acceptance Criteria**:

1. **EX-11** IF um exemplo não conseguir abrir a URL (sem rede, DNS ou timeout) THEN the system SHALL imprimir uma mensagem com a URL que falhou e terminar com código de saída 1.
2. **EX-12** WHEN um exemplo termina, com sucesso ou com erro THEN the system SHALL ter fechado todo navegador que ele abriu antes de o processo sair.

**Independent Test**: rodar um exemplo sem rede e ver a mensagem com a URL e o código 1.

---

### P1: Testes e arquivos gerados

**User Story**: Como estudante, quero rodar os testes sem internet e não commitar os prints por engano.

**Acceptance Criteria**:

1. **EX-14** WHILE os testes dos exemplos rodam the system SHALL responder às URLs de books.toscrape.com e quotes.toscrape.com com o HTML salvo em `test/fixtures/` via `page.route()`, sem nenhuma requisição chegar a esses sites.
2. **EX-15** The system SHALL manter `prints/` fora do git (`git check-ignore prints/navegar.png` responde o caminho).

---

## Sources

- Pedido do usuário colado no chat em 2026-12-20, "Parte 1 — Exemplos didáticos (um conceito por comando)": os 5 exemplos, seus sites, `npm run cli -- exemplo <nome>`, `allTextContents()`, `getAttribute('title')`, `li.next a`, `waitForURL()`, `fill()`/`click()`, "conferir se \"Logout\" apareceu", "O fetch volta sem citações e o Playwright traz todas"; e "pode seguir para a feature 2".
- Feature 1 (`.specs/features/base-projeto/spec.md`): `PlaywrightService`, config `HEADLESS`/`SLOW_MO`/`TIMEOUT`, CLI com código de saída.
