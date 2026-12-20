# API HTTP e README Design

**Spec**: `.specs/features/api/spec.md`

**Reviewed**: review.md

## Architecture Overview

Dois pontos de entrada sobre os mesmos serviços: a CLI (`src/cli.ts`, `AppModule`, já existe) e o servidor HTTP (`src/main.ts`, `ApiModule`, novo). A lógica do comando `coletar` (validar alvo, `paginas` e `saida`, coletar, gravar cada saída, montar o resumo) sai do `ColetarCommand` para um `ColetaService`, que devolve o resumo como objeto. O `ColetarCommand` só o formata em linhas de texto; o `ColetasController` o devolve em JSON. Assim CLI e API dão os mesmos números (API-11) e as mesmas mensagens (API-13).

```mermaid
sequenceDiagram
    participant C as cliente HTTP
    participant IC as ItensController
    participant CC as ColetasController
    participant CS as ColetaService
    participant B as BancoService
    participant S as ScraperService
    C->>IC: GET /itens?alvo=livros&limite&offset
    IC->>IC: valida alvo, limite, offset (400/404)
    IC->>B: listar(alvo, limite, offset)
    B-->>IC: { total, itens: ItemColetado[] }
    IC-->>C: 200 { alvo, total, itens snake_case }
    C->>CS: POST /coletas/livros { paginas, saida } (via CC)
    CS->>CS: valida (400/404), trava do alvo (409)
    CS->>S: coletar(alvo, paginas)
    CS->>B: salvar (try/catch próprio)
    CS-->>CC: ResumoColeta
    CC-->>C: 201 ou 502 com o resumo
```

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --- | --- | --- |
| `validarAmbiente`, `Ambiente`, `REGRAS` | `src/config/ambiente.ts` | Ganha a regra de `PORT` (inteiro 1..65535, padrão 3000), no mesmo formato de erro (API-02) |
| `ScraperService`, `ExcelService`, `BancoService` | `src/scraper`, `src/saidas`, `src/banco` | O `ColetaService` usa os três como o `ColetarCommand` usa hoje |
| `validarPaginas`, `validarSaida`, mensagem de alvo desconhecido | `src/comandos/coletar.command.ts` | Mudam para `src/scraper/coleta.service.ts`, com as mesmas mensagens |
| `primeiraLinha` | `src/exemplos/exemplo.ts` | Motivo das falhas no resumo |
| `criarModuloColeta`, `servicoComRotas`, `novoRegistro` | `test/modulo-coleta.ts`, `test/rotas.ts` | Testes da API sem internet: o mesmo módulo, agora com `createNestApplication()` e `listen(0)` |
| `rodarCli` | `test/cli.ts` | Modelo do `rodarServidor` (processo filho) para API-01, API-02 e API-18; `PORT` entra em `VARIAVEIS_DA_APP` |

### Integration Points

| System | Integration Method |
| --- | --- |
| HTTP | `@nestjs/platform-express` 12.7.3 (o adaptador padrão do Nest, já com o parser de JSON); os testes usam o `fetch` do Node 20 contra `app.listen(0)`, sem `supertest` |
| SQLite | `BancoService.listar` usa a mesma conexão sob demanda (`manualInitialization`) da feature 3 |

## Components

### PORT na config

- **Purpose**: porta do servidor HTTP.
- **Location**: `src/config/ambiente.ts`, `.env.example`
- **Interfaces**: `Ambiente.PORT: number`; regra: só dígitos, 1..65535, padrão 3000; erro `PORT: valor inválido "<x>" (esperado: inteiro de 1 a 65535)` (API-02). O `.env` é um só e é validado inteiro: a CLI também recusa um `PORT` inválido, com a mesma mensagem. BASE-01/02 comparam o objeto exato que `validarAmbiente` devolve e passam a esperar `PORT: 3000` (a regra que provam não muda). O `diagnostico` continua listando só as variáveis do Playwright e do scraper.
- **`SINAIS_PELO_NEST`**: chave interna de `Ambiente` (`boolean`, não lida do `.env`), `true` só na config do `ApiModule`: `opcoesConfig('api')` envolve o `validate` e acrescenta a chave; `opcoesConfig('cli')` não.

### PlaywrightService e sinais

- **Location**: `src/playwright/playwright.service.ts`
- **Mudança**: `launch({ ..., handleSIGINT: !sinaisPeloNest, handleSIGTERM: !sinaisPeloNest, handleSIGHUP: !sinaisPeloNest })`. Por padrão o Playwright instala handlers que fecham os navegadores e chamam `process.exit(130)` (`node_modules/playwright-core/lib/coreBundle.js:10404-10421`), o que no servidor concorre com o `enableShutdownHooks` do Nest e tira o código 0 (R1). Na CLI eles continuam ligados: são eles que fecham o Chromium num Ctrl+C no meio de um `coletar`.

### ApiModule e main.ts

- **Purpose**: subir o servidor HTTP.
- **Location**: `src/api/api.module.ts`, `src/main.ts`, `package.json` (`"start": "ts-node src/main.ts"`, `"start:prod": "node dist/main"`)
- **Interfaces**: `ApiModule` importa `ConfigModule.forRoot` com as mesmas opções do `AppModule` (uma função `opcoesConfig()` em `src/config/ambiente.ts` usada pelos dois), `ScraperModule`, `BancoModule`; controllers `ItensController`, `ColetasController`.
- **main.ts**: `NestFactory.create(ApiModule, { logger: false, abortOnError: false })` dentro de `try`; erro na criação (ex.: `PORT` inválido) → `console.error(erro.message)`, `process.exitCode = 1` (API-02; `logger: false` pelo mesmo motivo da feature 1: o logger do Nest repetiria a mensagem). Depois `app.useLogger(['error', 'warn'])`, para erros 500 aparecerem no terminal. `app.enableShutdownHooks(['SIGINT', 'SIGTERM'], { useProcessExit: true })` (API-18): sem `useProcessExit` o Nest, depois de fechar, reenvia o sinal ao próprio processo, que morre por sinal em vez de sair com código 0 (`node_modules/@nestjs/core/nest-application-context.js:237-258`). `await app.listen(PORT, '127.0.0.1')` (API-01), depois `console.log('API em http://localhost:<PORT>')`.

### BancoService.listar

- **Purpose**: ler os itens de um alvo.
- **Location**: `src/banco/banco.service.ts`
- **Interfaces**: `listar(alvo: string, limite: number, offset: number): Promise<{ total: number; itens: ItemColetado[] }>` - `conectar()` e `getRepository(ItemColetado).findAndCount({ where: { alvo }, order: { id: 'ASC' }, take: limite, skip: offset })` (API-03, API-05, API-09). O `where: { alvo }` é o que impede itens de outro alvo (N2).
- **`conectar()` com pedidos ao mesmo tempo** (R2): no servidor, dois pedidos podem chegar antes de a conexão abrir; `initialize()` duas vezes lança `CannotConnectAlreadyConnectedError`, e `isInitialized` fica `true` antes do `synchronize` terminar. `conectar()` guarda a promessa (`this.conexao ??= abrir()`) e todos esperam a mesma; se falhar, a promessa é descartada para o próximo pedido tentar de novo. Mesmo padrão do `lancamento` do `PlaywrightService`.

### ItensController

- **Purpose**: `GET /itens`.
- **Location**: `src/api/itens.controller.ts`
- **Passos**: `alvo` que não é texto (`?alvo=a&alvo=b` chega como array) é tratado como ausente; `limite`/`offset` que não são texto dão o erro de valor inválido com `JSON.stringify` do valor (R4). `@Query('alvo')` vazio ou ausente → `BadRequestException({ mensagem: 'Informe ?alvo=. Alvos disponíveis: livros' })` (API-06); fora de `ALVOS` (`Object.hasOwn`) → `NotFoundException({ mensagem: 'Alvo desconhecido: ...' })` (API-07); `limite`/`offset` validados com `^\d+$` e os limites (API-10); `listar`; cada item mapeado para `{ id, alvo, url_origem, dados, criado_em: toISOString(), atualizado_em: toISOString() }` (API-03, AD-002: a API mostra os nomes das colunas). Passar um objeto às exceções do Nest faz dele o corpo da resposta, inteiro.

### ColetaService

- **Purpose**: a regra do `coletar`, para CLI e API.
- **Location**: `src/scraper/coleta.service.ts` (provider do `ScraperModule`, exportado)
- **Interfaces**:
  - `executar(nomeAlvo: string, entrada: { paginas?: unknown; saida?: unknown }): Promise<ResumoColeta>`
  - `interface ResumoColeta { alvo: string; paginasLidas: number; itensColetados: number; banco?: { novos; atualizados; ignorados; caminho } | { falhou: string }; excel?: { caminho: string } | { falhou: string }; erro?: { url; mensagem }; duracaoS: number; completa: boolean }`
  - Erros de entrada com classes próprias: `EntradaInvalidaError` (`paginas`, `saida`) e `AlvoDesconhecidoError`; mensagens idênticas às de hoje.
- **Passos**: (1) alvo; (2) `paginas`: `undefined` → `'1'`; número → `String(n)`; texto → ele mesmo; outro tipo → `JSON.stringify` (sempre recusado), depois `validarPaginas` (API-13); (3) `saida` igual, depois `validarSaida`; (4) trava: `Set<string>` de alvos em andamento; alvo presente → `ColetaEmAndamentoError('Já existe uma coleta de livros em andamento')` (API-16); senão adiciona e solta no `finally` (API-17); (5) `coletar`, cada saída no seu `try/catch`, como hoje; `completa = !erro && nenhuma saída falhou`. As validações (1)-(4) vêm antes de `novaPagina()` (N3).
- **ColetarCommand**: chama `executar`, formata as mesmas linhas de hoje a partir do `ResumoColeta` e, se `!completa`, lança `Coleta incompleta: <motivos>`. Os testes COL-* da feature 3 continuam iguais e provam que nada mudou na CLI.

### ColetasController

- **Purpose**: `POST /coletas/:alvo`.
- **Location**: `src/api/coletas.controller.ts`
- **Corpo** (API-19, R5): antes de `executar`, o controller aceita só corpo ausente/`{}` ou um objeto simples (não array) com chaves dentro de `paginas`/`saida`, vindo como JSON; urlencoded ou outro tipo, array, ou chave desconhecida → `BadRequestException({ mensagem: 'Corpo inválido: envie um objeto JSON com paginas e/ou saida (recebido: <JSON.stringify do corpo, até 80 caracteres>)' })`. Um `curl -d '{...}'` sem `Content-Type` chega urlencoded como `{ '{"paginas":2}': '' }`: a chave desconhecida o recusa.
- **Passos**: `executar(alvo, body ?? {})`; `AlvoDesconhecidoError` → 404, `EntradaInvalidaError` → 400, `ColetaEmAndamentoError` → 409, cada um com `{ mensagem }`; resumo completo → 201 (o padrão do Nest para POST) com o JSON em snake_case (`paginas_lidas`, `itens_coletados`, `duracao_s`, `banco`, `excel`, `erro`); incompleto → `HttpException(corpo, 502)` (API-15). Outros erros sobem como 500.

### README

- **Location**: `README.md`; teste `test/readme.spec.ts`
- **Teste**: confere os títulos `##` das seções de DOC-01; cada `npm run <x>` está em `package.json` `scripts`; cada `exemplo <nome>` está em `NOMES_EXEMPLOS`; cada variável `NOME=` de um bloco de código está no `.env.example`; cada caminho entre crases que começa com `src/`, `test/` ou `.env` existe no disco (DOC-02, DOC-03).

## Error Handling

| Situação | Resposta |
| --- | --- |
| `PORT` inválido | Mensagem no stderr, código 1, sem servidor (API-02) |
| Porta ocupada | Erro do `listen` (`EADDRINUSE`) no stderr, código 1 |
| Entrada inválida / alvo desconhecido | 400 / 404 `{ mensagem }`, sem navegador (N3) |
| Coleta do mesmo alvo em andamento | 409 `{ mensagem }` |
| Coleta parou ou saída falhou | 502 com o resumo (API-15) |
| JSON malformado no corpo | 400 do próprio Nest (fora da spec) |
| Banco de produção sem tabela | 500, como na CLI (COL-16 da feature 3) |

## Must never

| # | Mecanismo |
| --- | --- |
| N1 | `enableShutdownHooks(['SIGINT','SIGTERM'], { useProcessExit: true })` → `app.close()` → `PlaywrightService.onModuleDestroy` (feature 1) e o fechamento do TypeORM; no servidor os handlers de sinal do Playwright ficam desligados para não sair antes com 130 - API-18 |
| N2 | `listar` filtra `where: { alvo }`; o teste grava itens de dois alvos e pede um - API-05 |
| N3 | O controller valida o corpo e o `ColetaService` valida alvo, entrada e trava antes de `novaPagina()`; os testes conferem `registro.paginas` vazio - API-13, API-14, API-19 |

## Testing

- `test/modulo-api.ts`, `criarModuloApi({ rotas, registro, ambiente })` (R6): monta `ConfigModule.forRoot({ isGlobal, ignoreEnvFile: true, validate: () => ({ ...validarAmbiente({}), TIMEOUT: 5000, SINAIS_PELO_NEST: true, ...ambiente }) })` + `ScraperModule` + `BancoModule` + os dois controllers, com o `PlaywrightService` das fixtures; devolve a app já em `listen(0, '127.0.0.1')` e a URL base. Banco num arquivo temporário: nunca o `.env` nem o `data/coletas.sqlite` da máquina.
- `src/api/*.spec.ts`: HTTP de verdade com `fetch` contra essa app. API-04 coleta 2 páginas das fixtures pelo `ColetaService` e compara os 40 `dados.link` do GET com um `SELECT` no banco.
- API-16: `OpcoesRotas.segurar?: Promise<void>` faz a rota da 1ª página esperar; o teste dispara o 1º POST, espera a página ser pedida, dispara o 2º (409), solta, e o 3º é aceito (API-17). Também depois de uma coleta que falhou.
- `test/servidor.ts`, `rodarServidor(env)` (R7): pega uma porta livre (`net.createServer().listen(0)`, lê a porta e fecha), sobe `ts-node src/main.ts` com `PORT` nela, espera a linha `API em` no stdout (até 20 s) e devolve a URL, o processo e uma função que envia um sinal e espera o código de saída.
- API-18 (R1), em processo filho, com Chromium aberto e sem internet: `TIMEOUT=1`, um `POST /coletas/livros` lança o Chromium e a navegação estoura em 1 ms (502); guarda os PIDs dos filhos do servidor (`pgrep -P`); SIGINT (e, noutro teste, SIGTERM) → código 0 em até 10 s, e nenhum daqueles PIDs continua vivo.
- Check real C1: `coletar livros --paginas=2` num banco de conferência, sobe o servidor nesse banco, `curl` em `/itens?alvo=livros` dá `total` 40.

## Risks & Concerns

| Risco | Onde | Impacto | Mitigação |
| --- | --- | --- | --- |
| A trava é por processo | `ColetaService` | CLI e API ao mesmo tempo podem coletar o mesmo alvo | O `UNIQUE(alvo, hash)` e o upsert do banco seguem impedindo duplicata; anotado no README |
| POST síncrono longo (50 páginas ≈ 1 min) | `ColetasController` | Cliente HTTP com timeout curto desiste | Q5 escolheu síncrono; README avisa |
| `criado_em` sem milissegundos, `atualizado_em` com | banco (nota do Verifier da feature 3) | Só aparência | ISO 8601 nos dois na resposta |

## Tech Decisions (only non-obvious ones)

| Decisão | Escolha | Porquê |
| --- | --- | --- |
| Reaproveitar a regra do `coletar` | `ColetaService` usado pela CLI e pela API | Mesmos números e mensagens nos dois pontos de entrada; os testes da CLI continuam provando a regra |
| Testes HTTP | `fetch` + `listen(0)` | Sem dependência nova; é HTTP de verdade |
| Encerramento | `useProcessExit: true` | Sai com código 0 depois de fechar tudo |
