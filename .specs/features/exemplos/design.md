# Exemplos didáticos Design

**Spec**: `.specs/features/exemplos/spec.md`
**Status**: Draft
**Reviewed**: review.md

---

## Architecture Overview

Um comando `exemplo [nome]` (nest-commander) recebe os 5 exemplos por injeção e roda o pedido. Cada exemplo é um provider com `nome`, `conceito` e `executar(saida)`. Quatro pedem a página ao `PlaywrightService` (feature 1); o `navegar` abre o próprio navegador pela API direta (Q2). Erros sobem como `Error` e o `serviceErrorHandler` do `src/cli.ts` (feature 1) imprime a mensagem e sai com 1.

```mermaid
flowchart TD
    CLI[src/cli.ts] --> CMD[ExemploCommand]
    CMD -->|nome desconhecido| ERRO[throw Error com a lista → exit 1]
    CMD --> NAV[NavegarExemplo]
    CMD --> LER[LerTextosExemplo]
    CMD --> PAG[ClicarPaginarExemplo]
    CMD --> LOG[LoginExemplo]
    CMD --> JS[ConteudoJsExemplo]
    NAV -->|chromium.launch → newContext → newPage| CR[Chromium próprio]
    LER & PAG & LOG & JS -->|novaPagina| PW[PlaywrightService]
    JS -->|BUSCAR_HTML| FETCH[fetch do Node]
    CMD -->|depois de executar| CONC[saida: Conceito: ...]
```

---

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --- | --- | --- |
| `PlaywrightService.novaPagina()` | `src/playwright/playwright.service.ts:39` | Página num contexto novo, com `TIMEOUT` aplicado; quem pede fecha o contexto (contrato da feature 1) |
| `PlaywrightModule` | `src/playwright/playwright.module.ts` | Importado pelo `ExemplosModule` |
| `ConfigService<Ambiente, true>` | `src/config/ambiente.ts` | `HEADLESS`, `SLOW_MO`, `TIMEOUT` para o navegador próprio do `navegar` |
| `serviceErrorHandler` com `exitCode = 1` | `src/cli.ts` | Todo `Error` lançado por um comando já vira mensagem no stderr e código 1 |
| `rodarCli()` | `test/cli.ts` | e2e de EX-01 (não precisa de rede) |
| `DiagnosticoCommand` | `src/comandos/diagnostico.command.ts` | Molde de comando com injeção |

### Integration Points

| System | Integration Method |
| --- | --- |
| books.toscrape.com, quotes.toscrape.com | `page.goto` (e `fetch` no `conteudo-js`); nos testes, `page.route('**')` responde tudo com `test/fixtures/` |

---

## Components

### Exemplo (contrato)

- **Purpose**: Forma comum dos 5 exemplos.
- **Location**: `src/exemplos/exemplo.ts`
- **Interfaces**:
  - `type Saida = (linha: string) => void`
  - `interface Exemplo { readonly nome: string; readonly conceito: string; executar(saida: Saida): Promise<void> }`
  - `abrir(pagina: Page, url: string): Promise<void>` - `pagina.goto(url)`; se o `goto` lançar, lança `Error('Não foi possível abrir <url>: <1ª linha do erro original>')` (EX-11).

### ExemploCommand

- **Purpose**: `npm run cli -- exemplo <nome>` (EX-01, EX-02).
- **Location**: `src/exemplos/exemplo.command.ts`
- **Interfaces**: `@Command({ name: 'exemplo', arguments: '[nome]', description })`; `run([nome]: string[])`.
- **Comportamento**: monta um `Map` nome → exemplo a partir dos 5 injetados. Nome ausente ou fora do mapa → `throw new Error('Exemplo desconhecido: "<nome>". Use um destes: navegar, ler-textos, clicar-paginar, login, conteudo-js')` (com nome ausente, a mensagem começa por `Informe o exemplo.`). Com sucesso, chama `executar(console.log)` e depois imprime `Conceito: <conceito>`.

### NavegarExemplo

- **Location**: `src/exemplos/navegar.exemplo.ts`
- **Dependencies**: `ConfigService<Ambiente, true>`
- **Interfaces**: `executar(saida, aoCriarPagina?: (pagina: Page) => Promise<void>)` - o segundo parâmetro existe só para os testes instalarem as rotas (`page.route`) e verem o navegador; o comando nunca o passa.
- **Passos**: `chromium.launch({ headless, slowMo })` → imprime `1. Browser aberto (headless)` ou `(com janela)`; `browser.newContext()` → `2. Contexto criado`; `contexto.newPage()` com `setDefaultTimeout(TIMEOUT)` → `3. Página aberta`; `aoCriarPagina?.(pagina)`; `abrir(pagina, 'https://books.toscrape.com/')`; imprime `Título: <page.title()>`; `mkdir('prints', { recursive: true })`; `page.screenshot({ path: 'prints/navegar.png', fullPage: true })`; imprime `Print salvo em prints/navegar.png`. Tudo depois do `launch` fica num `try`; o `finally` faz `browser.close()` (EX-12).

### LerTextosExemplo

- **Location**: `src/exemplos/ler-textos.exemplo.ts`
- **Dependencies**: `PlaywrightService`
- **Passos**: `abrir` a página 1; `locator('article.product_pod h3 a')`: `allTextContents()` para os textos e, para cada item, `nth(i).getAttribute('title')`; `locator('article.product_pod .price_color').allTextContents()`; imprime uma linha por livro, `<n>. <texto> | <title> | <preço>`, e antes delas `20 livros na página 1`. `finally`: `pagina.context().close()`.

### ClicarPaginarExemplo

- **Location**: `src/exemplos/clicar-paginar.exemplo.ts`
- **Passos**: `abrir` a página 1; `pagina.click('li.next a')` e `pagina.waitForURL('**/catalogue/page-2.html')` num `try`: qualquer erro ali vira `Error('Não foi possível abrir https://books.toscrape.com/catalogue/page-2.html: <1ª linha do erro>')` (EX-11); imprime `URL: <page.url()>`, `<texto de li.current, trim>` e `1º livro: <getAttribute('title') do 1º h3 a>`. `finally`: fecha o contexto.

### LoginExemplo

- **Location**: `src/exemplos/login.exemplo.ts`
- **Passos**: `abrir('https://quotes.toscrape.com/login')`; `fill('#username', 'estudante')`, `fill('#password', '123456')` (EX-13); `click('input[type=submit]')`; `getByRole('link', { name: 'Logout' }).waitFor()` (timeout = `TIMEOUT`). Aparecendo: imprime `Login OK` e `URL: <page.url()>`. Antes do clique, registra `pagina.on('requestfailed')` guardando a 1ª requisição com `isNavigationRequest()` que falhar. Se o `waitFor` lançar: havendo navegação que falhou, lança `Error('Não foi possível abrir <url da requisição>: <failure().errorText>')` (EX-11); senão lê `p.error` com `textContent({ timeout: 1000 })` (ausente → `sem mensagem na página`) e lança `Error('Login falhou: <texto>')` (EX-09). `finally`: fecha o contexto.

### ConteudoJsExemplo

- **Location**: `src/exemplos/conteudo-js.exemplo.ts`
- **Dependencies**: `PlaywrightService`, `BUSCAR_HTML`
- **Passos**: `html = await buscarHtml(url)`; conta `class="quote"` no HTML (regex) → `fetch(): <n> citações`; com o Playwright: `abrir(url)`, `locator('.quote').first().waitFor()`, `count()` → `Playwright: <n> citações`; imprime `1ª citação: <.text> - <.author>`. Erro do `buscarHtml` vira `Error('Não foi possível abrir <url>: <mensagem>')` (EX-11). `finally`: fecha o contexto.

### BUSCAR_HTML

- **Location**: `src/exemplos/buscar-html.ts`
- **Interfaces**: `export const BUSCAR_HTML = Symbol('BUSCAR_HTML')`; `type BuscarHtml = (url: string) => Promise<string>`; provider `{ provide: BUSCAR_HTML, inject: [ConfigService], useFactory: (config) => async (url) => { ... } }`: `fetch(url, { signal: AbortSignal.timeout(TIMEOUT) })`; resposta com `!res.ok` lança `Error('HTTP <status>')`; devolve `res.text()`. O `ConteudoJsExemplo` transforma qualquer erro dele em `Error('Não foi possível abrir <url>: <mensagem>')` (EX-11).
- **Por quê**: os testes trocam o provider por um que devolve `test/fixtures/quotes-js.html` (`overrideProvider`), sem rede; ensina provider por token.

### ExemplosModule

- **Location**: `src/exemplos/exemplos.module.ts`; importado pelo `AppModule`.
- **Providers**: os 5 exemplos, `ExemploCommand`, `BUSCAR_HTML`. **Imports**: `PlaywrightModule`.

### Fixtures e rotas de teste

- **Location**: `test/fixtures/` - `books-pagina-1.html`, `books-pagina-2.html`, `quotes-login.html`, `quotes-login-erro.html`, `quotes-logado.html`, `quotes-js.html`, `quotes-jquery.js` (copiados dos sites em 2026-12-20); `test/rotas.ts` com `instalarRotas(pagina, opcoes)` e `PlaywrightServiceComRotas`.
- **instalarRotas(pagina, opcoes)**: `pagina.route('**', ...)` responde **toda** requisição da página (EX-14): as URLs acima com seus arquivos; `POST /login` com um `<meta http-equiv="refresh" content="0;url=https://quotes.toscrape.com/">` (ou com `quotes-login-erro.html` quando `opcoes.loginFalha`); qualquer outra (CSS, imagens) com 404 vazio; `opcoes.semRede` faz `route.abort('internetdisconnected')` em tudo. Guarda cada URL pedida numa lista, para o teste conferir que nenhuma saiu sem resposta local.
- **Por que meta refresh**: um `route.fulfill` com status 302 faz o Chromium seguir o redirecionamento direto pela rede, sem passar pela rota (sonda de 2026-12-20: o `GET /` depois do 302 chegou ao site real). O refresh é uma navegação nova, que a rota intercepta.
- **Como os testes injetam as rotas**: para os 4 exemplos com `PlaywrightService`, o módulo de teste usa `overrideProvider(PlaywrightService).useClass(PlaywrightServiceComRotas)`, uma subclasse em `test/rotas.ts` cujo `novaPagina()` chama `super.novaPagina()` e `instalarRotas(pagina, opcoes)` antes de devolver. Por herdar, ela mantém o `onModuleDestroy` real: `modulo.close()` fecha o Chromium do teste. As `opcoes` vêm de um provider `OPCOES_ROTAS` (`useValue`) que cada teste define. Para o `navegar`, o teste passa `aoCriarPagina` com `instalarRotas`.

---

## Error Handling

- Todo erro vira `Error` com mensagem em português e sobe até o `serviceErrorHandler` (exit 1). O `CommandFactory.run` fecha o app no `finally`, e o `PlaywrightService` fecha o navegador compartilhado; o `navegar` fecha o seu no próprio `finally`.

---

## Must never

| # | Mechanism |
| --- | --- |
| N1 | Cada exemplo fecha o que abriu num `finally`: contexto (`pagina.context().close()`) nos 4 com `PlaywrightService`, `browser.close()` no `navegar`; o navegador compartilhado fecha no `onModuleDestroy` (feature 1) - EX-12 |
| N2 | Nenhum `catch` engole erro: exemplo que falha lança `Error`, e o `serviceErrorHandler` da feature 1 põe `exitCode = 1` - EX-01, EX-09, EX-11 |

---

## Risks & Concerns

| Concern | Location (file:line) | Impact | Mitigation |
| --- | --- | --- | --- |
| Os sites podem mudar o HTML | `test/fixtures/` | Testes offline passam e o exemplo real quebra | Checks C1-C5 rodam cada exemplo contra o site real |
| Teste do `navegar` escreve `prints/navegar.png` na raiz do repo | `src/exemplos/navegar.exemplo.ts` | Arquivo gerado no repo | `prints/` no `.gitignore` (EX-15) |
| `TimeoutError` no login espera o `TIMEOUT` inteiro (30 s padrão) | `src/exemplos/login.exemplo.ts` | Teste de EX-09 lento | O teste usa `TIMEOUT` 2000 no módulo de teste |

---

## Tech Decisions (only non-obvious ones)

| Decision | Choice | Rationale |
| --- | --- | --- |
| Um comando com argumento | `exemplo [nome]` com um `Map`, não 5 subcomandos | Lista de nomes num lugar só; a mensagem de EX-01 sai do mesmo `Map` |
| `fetch` por token | `BUSCAR_HTML` | Teste sem rede sem mexer no `fetch` global |
| Hook só de teste no `navegar` | parâmetro opcional `aoCriarContexto` | O `navegar` cria o próprio contexto (Q2), então não há outro ponto para instalar a rota |
