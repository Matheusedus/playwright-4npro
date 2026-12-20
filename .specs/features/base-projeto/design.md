# Base do projeto Design

**Spec**: `.specs/features/base-projeto/spec.md`
**Status**: Draft
**Reviewed**: review.md

---

## Architecture Overview

App NestJS iniciada só pela CLI (`src/cli.ts`). O `AppModule` importa o `ConfigModule` global, que valida o ambiente, e o `PlaywrightModule`, que exporta o `PlaywrightService`. O comando `diagnostico` é um provider do `AppModule` (por enquanto, o módulo de comandos é o próprio `AppModule`).

```mermaid
sequenceDiagram
    participant U as Terminal
    participant CLI as src/cli.ts (CommandFactory.run)
    participant CFG as ConfigModule (validarAmbiente)
    participant CMD as DiagnosticoCommand
    participant PW as PlaywrightService
    participant CR as Chromium
    U->>CLI: npm run cli -- diagnostico
    CLI->>CFG: cria o app; valida .env + process.env
    alt ambiente inválido
        CFG-->>CLI: Error (BASE-03)
        CLI-->>U: mensagem no stderr, exit 1
    end
    CLI->>CMD: run()
    CMD->>PW: novaPagina()
    PW->>CR: chromium.launch({headless, slowMo}) (uma vez só)
    CR-->>PW: Browser
    PW-->>CMD: Page (contexto novo, timeout = TIMEOUT)
    CMD-->>U: imprime config e versão
    CLI->>PW: app.close() no finally → onModuleDestroy → browser.close()
    CLI-->>U: exit 0 (ou 1 via serviceErrorHandler)
```

---

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --- | --- | --- |
| Nenhum código no repo | - | Projeto vazio; só `.claude/` e `.specs/` |
| `ConfigModule.forRoot({ validate })` | `@nestjs/config` 12.1.1 | A função `validate` recebe `.env` + `process.env` e o valor que ela devolve é o que o `ConfigService.get` retorna (lido em `dist/config.module.js:134-160`, 2026-12-20) |
| `CommandFactory.run` + `CommandRunner` | `nest-commander` 3.21.0 | `run` fecha o app num `finally` (ver spec External behavior) |
| `CommandTestFactory` | `nest-commander-testing` | Monta o app de comandos dentro do Jest para BASE-10/BASE-11 |

### Integration Points

| System | Integration Method |
| --- | --- |
| Chromium | `chromium` de `playwright` 1.66.1, baixado por `npx playwright install chromium` em `~/.cache/ms-playwright` |

---

## Components

### validarAmbiente

- **Purpose**: Converte e valida as 5 variáveis; é onde vive a regra de BASE-01..03.
- **Location**: `src/config/ambiente.ts`
- **Interfaces**:
  - `validarAmbiente(env: Record<string, unknown>): Ambiente` - devolve os 5 valores tipados ou lança `Error` com todas as variáveis inválidas, cada uma como `VAR: valor inválido "<recebido>" (esperado: ...)`.
  - `type Ambiente = { HEADLESS: boolean; SLOW_MO: number; TIMEOUT: number; SAIDA: 'excel' | 'db' | 'ambos'; DB_PATH: string }`
- **Dependencies**: nenhuma (função pura, sem Joi/zod)
- **Reuses**: -
- **Regras**: variável ausente ou string vazia → padrão de BASE-01. `HEADLESS` aceita só `true`/`false` (minúsculas, sem espaços ao redor depois de `trim`). `SLOW_MO`/`TIMEOUT` aceitam só `^\d+$`; `TIMEOUT` > 0. `DB_PATH` aceita qualquer string não vazia.

### AppModule

- **Purpose**: Raiz da app; liga config, Playwright e comandos.
- **Location**: `src/app.module.ts`
- **Interfaces**: `ConfigModule.forRoot({ isGlobal: true, validate: validarAmbiente })`, importa `PlaywrightModule`, provê `DiagnosticoCommand`.
- **Dependencies**: `@nestjs/config`, `PlaywrightModule`

### PlaywrightService

- **Purpose**: Dono único do navegador: abre sob demanda, reaproveita, fecha no fim.
- **Location**: `src/playwright/playwright.service.ts`, `src/playwright/playwright.module.ts` (exporta o service)
- **Interfaces**:
  - `novaPagina(): Promise<Page>` - abre o navegador se preciso, cria `browser.newContext()` e `context.newPage()`, aplica `page.setDefaultTimeout(TIMEOUT)`. Contrato: quem pede a página fecha o contexto dela com `await page.context().close()` quando termina (o `DiagnosticoCommand` faz isso num `finally`); o que sobrar fecha junto com o navegador no `onModuleDestroy`.
  - `get navegador(): Browser | undefined` - o navegador aberto, ou `undefined` antes do primeiro pedido (BASE-04, e para os testes conferirem o mesmo navegador e `isConnected()`).
  - `onModuleDestroy(): Promise<void>` - espera um lançamento em andamento, fecha o navegador e limpa o estado; com nada aberto, retorna sem fazer nada (BASE-07, BASE-08).
- **Dependencies**: `ConfigService<Ambiente, true>`
- **Estado interno**: `private lancamento?: Promise<Browser>` e `private encerrando = false`. O primeiro `novaPagina()` cria a promessa; os pedidos seguintes esperam a mesma (BASE-06). Quando o navegador abre, o service registra `browser.on('disconnected')`, que descarta a promessa: se o Chromium cair, o próximo pedido abre outro. `onModuleDestroy` liga `encerrando` antes de tudo; com `encerrando` ligado, `novaPagina()` rejeita com `PlaywrightService encerrado` e nunca abre navegador. Se o lançamento falhar, a promessa é descartada (o próximo pedido tenta de novo) e o erro é traduzido: mensagem contendo `Executable doesn't exist` vira `Chromium não encontrado. Rode: npx playwright install chromium` seguida da primeira linha do erro original (BASE-09).

### DiagnosticoCommand

- **Purpose**: Prova a base de ponta a ponta (BASE-10).
- **Location**: `src/comandos/diagnostico.command.ts`
- **Interfaces**: `@Command({ name: 'diagnostico', description: ... })`, `run(): Promise<void>` - pede `novaPagina()`, imprime com `console.log` uma linha por variável (`HEADLESS: true` ...) e `Chromium: <browser.version()>`.
- **Dependencies**: `ConfigService<Ambiente, true>`, `PlaywrightService`

### cli.ts

- **Purpose**: Ponto de entrada dos comandos.
- **Location**: `src/cli.ts`
- **Interfaces**: `CommandFactory.run(AppModule, { logger: ['error', 'warn'], abortOnError: false, serviceErrorHandler })`. O `serviceErrorHandler` imprime `err.message` com `console.error` e faz `process.exitCode = 1` (sem `process.exit`, para o `finally` do `CommandFactory.run` fechar o app). Um erro na criação do app (BASE-03) chega a um `.catch` em volta do `run`, que imprime `err.message` com `console.error` e faz `process.exitCode = 1`. O `abortOnError: false` é o que faz o erro chegar ao `.catch`: com o padrão `true`, o Nest registra o erro e chama `process.exit(1)` sozinho (`@nestjs/core/nest-factory.js:25,101,131`).
- **Por quê**: o `serviceErrorHandler` padrão do nest-commander só faz `process.stderr.write(err.toString())` e o processo sai com 0 (lido em `node_modules/nest-commander/src/command-runner.service.js:45-49`, 2026-12-20) - BASE-12 exige 1.

### Projeto (arquivos de base)

- **Location**: `package.json`, `tsconfig.json`, `tsconfig.build.json`, `nest-cli.json`, `jest.config.ts`, `.oxlintrc.json`, `.gitignore`, `.env.example`
- **Formato de módulo**: segue o template oficial do Nest 12 (`@nestjs/schematics` 12, `application/files/ts`): `tsconfig` com `module`/`moduleResolution` `nodenext`, `target` `ES2023`, decorators ligados, sem `"type": "module"` no `package.json`, então a saída é CommonJS e carrega os pacotes do Nest 12 (só ESM) pelo `require(esm)` do Node. Por isso `"engines": { "node": ">=20.19" }`.
- **Scripts**: `build` = `nest build`; `cli` = `ts-node src/cli.ts`; `test` = `node --experimental-vm-modules ./node_modules/jest/bin/jest.js` (o mesmo do template: sem a flag o Jest 30 não carrega os pacotes ESM do Nest 12); `lint` = `oxlint --type-aware src/ test/` com o `.oxlintrc.json` do template.
- **Jest**: `jest.config.ts` do template, com `testRegex` `.*\\.(spec|e2e-spec)\\.ts$` e `testTimeout: 60000`.
- **Versões**: `@nestjs/*` 12, `nest-commander` 3.21, `playwright` 1.66.1, `typescript` `~6.0.3` (o `@nestjs/cli` 12 depende de `~6.0.2` e o `ts-jest` 29.4 aceita `<7`), `jest` 30, `ts-jest` 29.4, `ts-node` 10.9, `oxlint` + `oxlint-tsgolint` do template.
- **`.gitignore`**: `node_modules/`, `dist/`, `.env`, `coverage/`.
- **`.env.example`**: as 5 variáveis com os padrões de BASE-01.

---

## Error Handling

- O app só é criado depois que `validarAmbiente` passa; nenhum navegador abre antes disso.
- Erro dentro de um comando → `serviceErrorHandler` (exit 1) → `finally` do `CommandFactory.run` → `app.close()` → `PlaywrightService.onModuleDestroy`.

---

## Must never

| # | Mechanism |
| --- | --- |
| N1 | Só o `PlaywrightService` abre navegador; depois de `onModuleDestroy` começar, `novaPagina()` rejeita sem abrir (`encerrando`); ele fecha em `onModuleDestroy`, que o `CommandFactory.run` chama num `finally`; o `cli.ts` nunca chama `process.exit`, só `process.exitCode`. Teste: o processo da CLI termina sozinho (um Chromium aberto prenderia o Node) - BASE-11 |
| N2 | `validarAmbiente` lança erro para qualquer valor presente e fora do formato; padrão só para variável ausente ou vazia - BASE-03 |
| N3 | Promessa única `lancamento` memorizada no service, criada de forma síncrona no primeiro pedido - BASE-06 |

---

## Testing (proposta para `.specs/STATE.md`)

| Code layer | Test type | Depth | Location | Command |
| --- | --- | --- | --- | --- |
| Função de regra (config) | unit | 1:1 aos critérios, cada caso de erro | `src/**/*.spec.ts` | `npx jest <file>` |
| Service com Chromium real | integração | 1:1 aos critérios; `page.setContent()`, sem internet | `src/**/*.spec.ts` | `npx jest <file>` |
| Comando CLI | e2e (processo `ts-node src/cli.ts` de verdade) ou `CommandTestFactory` | código de saída, stdout/stderr | `test/*.e2e-spec.ts` | `npx jest test/` |

Testes que precisam de `PLAYWRIGHT_BROWSERS_PATH` (BASE-09, BASE-12) rodam a CLI num processo filho: o Playwright lê essa variável só no início do processo (testado em 2026-12-20: mudá-la depois do `require` não tem efeito).

---

## Risks & Concerns

| Concern | Location (file:line) | Impact | Mitigation |
| --- | --- | --- | --- |
| Teste e2e lento (ts-node + Chromium) | `test/cli.e2e-spec.ts` | Jest estoura o timeout padrão de 5 s | `testTimeout: 60000` no `jest.config.ts` |
| Erro de comando depois do navegador aberto não tem gatilho real nesta feature | `src/comandos/diagnostico.command.ts` | BASE-11 no caminho de erro só é provado pelo erro de lançamento | O fechamento vem do `finally` do `CommandFactory.run` (verificado no código); BASE-11 é testado com o processo terminando sozinho em sucesso e em erro |
| TypeScript 7 é a versão `latest` no npm | `package.json` | `npm i typescript` quebraria ts-jest e Nest CLI | Fixar `~6.0.3` |

---

## Tech Decisions (only non-obvious ones)

| Decision | Choice | Rationale |
| --- | --- | --- |
| Validação do `.env` | Função `validate` própria, sem Joi/zod | 5 variáveis; código didático e sem dependência extra |
| Criação do projeto | Arquivos escritos à mão, não `nest new` | `nest new` cria controller e `main.ts`, que ficam para a feature 4 (Q4) |
| Um contexto por página | `novaPagina()` cria `newContext()` a cada chamada | Isola cookies e sessão entre usos (o login da feature 2 não vaza para o scraper) |
