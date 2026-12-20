# Scraper com saídas Excel e SQLite Design

**Spec**: `.specs/features/scraper/spec.md`
**Status**: Draft
**Reviewed**: review.md

---

## Architecture Overview

O comando `coletar <alvo>` valida tudo antes de abrir o navegador, pede ao `ScraperService` os itens (que volta com o que coletou e, se houve, o erro, sem lançar), entrega os itens a cada saída pedida de forma independente e imprime o resumo. Se a coleta ou uma saída falhou, lança um `Error` depois do resumo, e o `serviceErrorHandler` da feature 1 põe código 1.

```mermaid
sequenceDiagram
    participant U as Terminal
    participant CMD as ColetarCommand
    participant SC as ScraperService
    participant PW as PlaywrightService
    participant XL as ExcelService
    participant DB as BancoService
    U->>CMD: coletar livros --paginas=2 --saida=ambos
    CMD->>CMD: alvo existe? paginas 1..maxPaginas? saida válida? (COL-06/07/15)
    CMD->>SC: coletar(alvo, 2)
    SC->>PW: novaPagina()
    SC->>SC: antes?(pagina) → abrir(url) → [esperar itens → extrair → próxima]×N
    SC-->>CMD: { itens, paginasLidas, erro? }
    opt excel ou ambos
        CMD->>XL: salvar(alvo, itens) (try/catch próprio)
    end
    opt db ou ambos
        CMD->>DB: salvar(alvo, itens) (try/catch próprio)
    end
    CMD-->>U: resumo; throw se erro na coleta ou numa saída
```

---

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --- | --- | --- |
| `PlaywrightService.novaPagina()` | `src/playwright/playwright.service.ts` | Página com `TIMEOUT`; o ScraperService fecha o contexto no `finally` |
| `abrir()`, `primeiraLinha()` | `src/exemplos/exemplo.ts` | `page.goto` com a mensagem `Não foi possível abrir <url>: ...` (importados como estão, sem mover) |
| `servicoComRotas`, `instalarRotas`, `novoRegistro`, `lerFixture` | `test/rotas.ts` | Testes do scraper e do comando sem internet; ganha a fixture `books-pagina-50.html` na tabela de URLs |
| `rodarCli()` | `test/cli.ts` | e2e das validações (COL-06, COL-07, COL-15), que não abrem navegador |
| `serviceErrorHandler` (exit 1) | `src/cli.ts` | Erro lançado pelo comando vira mensagem e código 1 |
| `ConfigService<Ambiente, true>` | `src/config/ambiente.ts` | `SAIDA` (padrão do `--saida`), `DB_PATH` |

### Integration Points

| System | Integration Method |
| --- | --- |
| SQLite | `@nestjs/typeorm` 12.0.3 + `typeorm` 1.1.4 + `better-sqlite3` ^12.11 (driver `better-sqlite3`) |
| Excel | `exceljs` 4.4.0 |

---

## Components

### Alvo (tipos)

- **Location**: `src/scraper/alvo.ts`
- **Interfaces**:
  ```typescript
  interface Campo {
    nome: string;                 // nome da coluna/chave em dados
    seletor?: string;             // relativo ao item; ausente = o próprio item
    tipo: 'texto' | 'atributo';
    atributo?: string;            // obrigatório quando tipo = 'atributo'
    transformar?: (valor: string, contexto: { urlPagina: string }) => unknown;
  }
  interface Alvo {
    nome: string;
    url: string;
    seletorItens: string;
    campos: Campo[];
    campoChave: string;           // nome do campo cujo valor gera o hash (COL-14)
    seletorProxima?: string;      // link da próxima página; ausente = 1 página
    maxPaginas: number;
    antes?: (pagina: Page) => Promise<void>;
  }
  ```
  `Campo.nome` em snake_case (AD-002): vira a chave em `dados` e o cabeçalho do Excel.
  Valor lido nulo (elemento sem texto ou sem o atributo) chega ao `transformar` como `''`.

### ALVOS

- **Location**: `src/scraper/alvos.ts`
- **Interfaces**: `export const ALVOS: Record<string, Alvo>` com `livros`:
  - `url` `https://books.toscrape.com/`, `seletorItens` `article.product_pod`, `seletorProxima` `li.next a`, `maxPaginas` 50, `campoChave` `link`.
  - campos, nesta ordem: `titulo` (`h3 a`, atributo `title`); `preco` (`.price_color`, texto → `Number(valor.replace(/[^\d.]/g, ''))`); `disponibilidade` (`.availability`, texto → `trim`); `nota` (`p.star-rating`, atributo `class` → palavra `One`..`Five` → 1..5; palavra desconhecida → `null`); `link` (`h3 a`, atributo `href` → `''` quando vazio, senão `new URL(valor, urlPagina).href`; sem isso um `href` vazio viraria a URL da página e colidiria no hash).

### extrairItens

- **Location**: `src/scraper/extrair.ts`
- **Interfaces**: `extrairItens(pagina: Page, alvo: Alvo, urlPagina = pagina.url()): Promise<Record<string, unknown>[]>` - para cada `locator(seletorItens).nth(i)`, cada campo lê `textContent()` ou `getAttribute(atributo)` no elemento (`item.locator(seletor).first()` ou o próprio item) e aplica `transformar`. Antes de ler, confere `count()` do elemento do campo: com 0, o valor é `''` na hora, sem esperar o `TIMEOUT` (um livro sem nota não derruba a página). O `urlPagina` explícito existe porque `page.setContent()` deixa a página em `about:blank` (COL-09).

### ScraperService

- **Location**: `src/scraper/scraper.service.ts`, `src/scraper/scraper.module.ts`
- **Dependencies**: `PlaywrightService`, `ConfigService` (`TIMEOUT` para a mensagem de COL-18)
- **Interfaces**:
  - `coletar(alvo: Alvo, paginas: number): Promise<ResultadoColeta>`
  - `interface ItemExtraido { urlOrigem: string; dados: Record<string, unknown> }`
  - `interface ResultadoColeta { itens: ItemExtraido[]; paginasLidas: number; erro?: { url: string; mensagem: string } }`
- **Passos**: `novaPagina()`; num `try` que cobre tudo até o fim do laço: `await alvo.antes?.(pagina)` (erro vira `erro = { url: <pagina.url() no momento>, mensagem: 'Falha no gancho antes: <1ª linha>' }`); `abrir(pagina, alvo.url)` (erro vira `erro = { url: alvo.url, ... }`, com 0 itens); para `i` de 1 a `paginas`: `locator(seletorItens).first().waitFor()` (se lançar: `Itens não encontrados em <url>: o seletor "<seletorItens>" não apareceu em <TIMEOUT> ms`, COL-18); `extrairItens` → cada item com `urlOrigem = pagina.url()`; `paginasLidas++`; se `i < paginas`: sem `seletorProxima` ou com `count() === 0` → para (COL-04); senão `href` do link → `abrir(pagina, new URL(href, pagina.url()).href)`. Qualquer erro dentro do laço vira `resultado.erro = { url: <a URL que estava sendo aberta ou lida>, mensagem }` e encerra o laço, sem lançar (COL-19). `finally`: `pagina.context().close()`.
- **Por que `goto` no href e não `click`**: o `href` dá a URL exata da próxima página, que é a URL do erro quando ela falha; o clique com `waitForURL` já é o conceito do exemplo `clicar-paginar`.

### ExcelService

- **Location**: `src/saidas/excel.service.ts`
- **Interfaces**: `salvar(alvo: Alvo, itens: ItemExtraido[], agora = new Date()): Promise<string>` - devolve o caminho.
- **Passos**: `mkdir('exports', { recursive: true })`; nome `exports/<alvo.nome>_<AAAA-MM-DD_HH-mm-ss>.xlsx` com a hora local de `agora` (COL-10); planilha com `views: [{ state: 'frozen', ySplit: 1 }]`; `columns` = campos do alvo na ordem (`header` e `key` = `campo.nome`); uma linha por `item.dados` (números ficam números, `null` fica célula vazia); `getRow(1).font = { bold: true }`; largura de cada coluna = maior `String(valor).length` entre cabeçalho e valores, + 2 (COL-11).

### ItemColetado (entidade)

- **Location**: `src/banco/item-coletado.entity.ts`
- ```typescript
  @Entity('itens_coletados')
  @Unique(['alvo', 'hash'])
  class ItemColetado {
    @PrimaryGeneratedColumn() id: number;
    @Column() alvo: string;
    @Column({ name: 'url_origem' }) urlOrigem: string;
    @Column('simple-json') dados: Record<string, unknown>;
    @Column() hash: string;
    @CreateDateColumn({ name: 'criado_em' }) criadoEm: Date;
    @UpdateDateColumn({ name: 'atualizado_em' }) atualizadoEm: Date;
  }
  ```

### NODE_ENV na config

- **Location**: `src/config/ambiente.ts` (feature 1)
- `Ambiente` ganha `NODE_ENV?: string`, repassado sem validação e só quando definido (no `.env` ou no processo). **Por quê**: com `validate`, o `@nestjs/config` só entrega (e só copia para o `process.env`) as chaves que a função devolve; um `NODE_ENV=production` escrito no `.env` nunca chegaria ao `process.env.NODE_ENV` (`@nestjs/config/dist/config.module.js:134-170`). Sem `NODE_ENV`, a chave não aparece, e os testes BASE-01/BASE-02 da feature 1 seguem iguais.

### opcoesBanco e BancoModule

- **Location**: `src/banco/banco.module.ts`, `src/banco/opcoes-banco.ts`
- **Interfaces**: `opcoesBanco(dbPath: string, nodeEnv: string | undefined): TypeOrmModuleOptions` - `{ type: 'better-sqlite3', database: dbPath, entities: [ItemColetado], synchronize: nodeEnv !== 'production', manualInitialization: true }` (COL-16). `manualInitialization`: o banco não conecta ao iniciar a app (o padrão conecta e tenta 10 vezes, 3 s entre elas, antes de qualquer comando rodar: uma falha no banco mataria a CLI sem Excel e sem resumo, contra COL-20); quem conecta é o `BancoService`, na primeira gravação. O módulo usa `TypeOrmModule.forRootAsync({ inject: [ConfigService], useFactory })`, cujo `useFactory` chama `opcoesBanco(DB_PATH, config.get('NODE_ENV'))`; exporta `TypeOrmModule.forFeature([ItemColetado])` e o `BancoService`.

### BancoService

- **Location**: `src/banco/banco.service.ts`
- **Interfaces**: `salvar(alvo: Alvo, itens: ItemExtraido[]): Promise<{ novos: number; atualizados: number; ignorados: number }>`
- **Passos**: se `!dataSource.isInitialized`: cria a pasta de `DB_PATH` (`mkdir(dirname, { recursive: true })`, exceto `:memory:`) e `await dataSource.initialize()` - dentro do `salvar`, então uma falha aqui cai no `try/catch` da saída banco (COL-20); o `TypeOrmModule` fecha a conexão no `app.close()` só se ela foi aberta (`@nestjs/typeorm` `typeorm-core.module.js:120-125`). Depois: itens cujo `dados[alvo.campoChave]` é `undefined`, `null` ou `''` saem do lote e contam em `ignorados` (COL-22); dos outros, `hash = sha256(String(item.dados[alvo.campoChave]))` em hex (COL-14); itens repetidos no mesmo lote (mesmo hash) ficam só com o último; `existentes` = `find({ where: { alvo: alvo.nome, hash: In(hashes) } })`; `upsert(linhas, { conflictPaths: ['alvo', 'hash'], skipUpdateIfNoValuesChanged: false })` com `atualizadoEm: new Date()` em cada linha (COL-13); `atualizados = existentes.length`, `novos = linhas.length - atualizados`. Tudo dentro de `dataSource.transaction`, para a contagem e a gravação verem o mesmo estado.
- **Por que `atualizadoEm` explícito**: no TypeORM 1.1.4 o `upsert` atualiza as colunas passadas, mas não o `@UpdateDateColumn` (sonda de 2026-12-20: `atualizadoEm` ficou com a hora da inserção; com o valor explícito mudou e `id`/`criadoEm` ficaram).

### ColetarCommand

- **Location**: `src/comandos/coletar.command.ts`; provider do `ScraperModule`.
- **Interfaces**: `@Command({ name: 'coletar', arguments: '<alvo>' })`; `@Option({ flags: '--saida <saida>' })` e `@Option({ flags: '--paginas <n>' })`, cada uma devolvendo a string crua (a validação é no `run`).
- **Ordem no `run`**: (1) alvo em `ALVOS`, senão `Error('Alvo desconhecido: "<x>". Alvos disponíveis: livros')` (COL-07); (2) `paginas` = `--paginas` ou `'1'` (COL-05), aceito só se `^\d+$` e 1..`maxPaginas`, senão `Error('--paginas inválido: "<x>" (use um inteiro de 1 a <max>)')` (COL-06); (3) `saida` = `--saida` ou `SAIDA`, aceita `excel|db|ambos`, senão `Error('--saida inválida: "<x>" (use excel, db ou ambos)')` (COL-15). Só então `coletar`; depois cada saída pedida num `try/catch` próprio (COL-20); imprime o resumo; havendo `resultado.erro` ou saída que falhou, `throw new Error('Coleta incompleta: <motivos>')` (COL-19).
- **Resumo** (COL-17), uma linha cada: `Resumo da coleta`, `Alvo: livros`, `Páginas lidas: 2`, `Itens coletados: 40`, `Banco: 40 novos, 0 atualizados (<DB_PATH>)`, com `, <n> ignorados (sem <campoChave>)` antes do parêntese quando houver, ou `Banco: falhou - <motivo>`, `Excel: <caminho>` ou `Excel: falhou - <motivo>`, `Duração: 3.2 s`, e `Erro na coleta: <url>: <mensagem>` quando houve.

### Módulos

- `ScraperModule` (`src/scraper/scraper.module.ts`): importa `PlaywrightModule` e `BancoModule`; provê `ScraperService`, `ExcelService`, `ColetarCommand`. `AppModule` importa `ScraperModule`.

---

## Error Handling

- Validações de entrada antes de `novaPagina()`: entrada errada nunca abre o navegador (COL-06).
- O `ScraperService` nunca lança depois de abrir a página: devolve `erro` com o que já tinha; o comando decide o código de saída depois de gravar e resumir.
- Excel e banco em `try/catch` separados: a falha de um não impede o outro (COL-20).

---

## Must never

| # | Mechanism |
| --- | --- |
| N1 | Restrição `UNIQUE (alvo, hash)` no banco + `upsert` com `conflictPaths: ['alvo', 'hash']` no `BancoService`; o hash vem só do link, então o mesmo livro sempre cai na mesma linha - COL-13, COL-14 |
| N2 | `opcoesBanco` liga `synchronize` só quando `NODE_ENV !== 'production'` - COL-16 |
| N3 | Erro na coleta ou numa saída vira `throw` no fim do `run`, depois do resumo, e o `serviceErrorHandler` põe código 1; o resumo imprime a linha `Erro na coleta`/`falhou` - COL-19, COL-20 |
| N4 | `ScraperService` fecha o contexto no `finally`; o navegador fecha no `onModuleDestroy` (feature 1) - COL-21 |

---

## Risks & Concerns

| Concern | Location (file:line) | Impact | Mitigation |
| --- | --- | --- | --- |
| SQLite criado em disco | `data/coletas.sqlite` | Arquivo gerado no repo | `data/` e `exports/` no `.gitignore`; com `manualInitialization`, só a coleta com saída `db`/`ambos` cria o arquivo |
| `better-sqlite3` é módulo nativo | `package.json` | `npm install` precisa de binário pronto para a versão do Node | A 12.11 tem binários prontos para Node 20-26 (instalou sem compilar na sonda) |
| Sites podem mudar o HTML | `test/fixtures/` | Testes offline passam e a coleta real quebra | Checks C1-C2 contra o site real |
| Upsert de chave repetida no mesmo lote | `src/banco/banco.service.ts` | SQLite recusa atualizar a mesma linha duas vezes num comando | Lote deduplicado por hash antes do upsert |

---

## Tech Decisions (only non-obvious ones)

| Decision | Choice | Rationale |
| --- | --- | --- |
| `better-sqlite3` | ^12.11 em vez da 13 | A 13 exige Node 22; o pedido é Node 20+ |
| Resultado da coleta | `ScraperService` devolve `erro` em vez de lançar | COL-19 exige salvar o que já foi coletado |
| Paginação | `goto` no `href` da próxima | URL exata para a mensagem de erro (COL-19) |
| Contagem novos/atualizados | `find` + `upsert` numa transação | O `upsert` não diz quais linhas eram novas |
