# Playwright 4npro

Projeto de estudo em **NestJS + Playwright**. O Playwright abre páginas num navegador de verdade e captura o que está na tela. O NestJS organiza tudo em módulos. Os dados coletados vão para **Excel** e/ou **SQLite** e podem ser consultados por uma **API HTTP**.

O projeto tem duas partes:

1. **Exemplos didáticos**: cinco comandos curtos, cada um ensinando um conceito do Playwright.
2. **Scraper completo**: coleta os livros de [books.toscrape.com](https://books.toscrape.com/) com paginação, salva sem duplicar e expõe tudo pela API.

Stack: Node 20+, TypeScript, NestJS 12, Playwright (a biblioteca `playwright`), nest-commander, TypeORM + better-sqlite3, ExcelJS, @nestjs/config e Jest.

## Instalação

```bash
npm install
# O Playwright não traz o navegador junto: este comando baixa o Chromium que ele controla.
npx playwright install chromium
# Opcional: copie a configuração e ajuste
cp .env.example .env
```

Todas as variáveis são opcionais; sem elas valem os padrões do `.env.example`:

| Variável | Padrão | Para que serve |
| --- | --- | --- |
| `HEADLESS` | `true` | `false` abre a janela do navegador para você ver o que acontece |
| `SLOW_MO` | `0` | Atraso, em ms, antes de cada ação (bom junto com `HEADLESS=false`) |
| `TIMEOUT` | `30000` | Tempo máximo, em ms, de cada ação ou espera da página |
| `SAIDA` | `ambos` | Onde o `coletar` salva: `excel`, `db` ou `ambos` |
| `DB_PATH` | `data/coletas.sqlite` | Arquivo do SQLite |
| `PORT` | `3000` | Porta da API |

Um valor inválido (ex.: `HEADLESS=talvez`) derruba a inicialização com uma mensagem dizendo qual variável está errada. É o princípio do *fail fast*: um erro de digitação não vira um padrão em silêncio.

Para conferir se está tudo certo:

```bash
npm run cli -- diagnostico   # mostra a config lida e a versão do Chromium
npm test                     # todos os testes (não precisam de internet)
npm run build                # compila para dist/
```

## O que é o Playwright e para que serve

O Playwright é uma biblioteca da Microsoft para **controlar navegadores por código**: Chromium, Firefox e WebKit (o motor do Safari). Ele abre páginas, clica, preenche, espera e lê o que está na tela, como uma pessoa faria.

Usos principais:

- **Testes E2E (ponta a ponta)**: é o uso mais comum no mercado, com o runner `@playwright/test`. O teste abre a sua aplicação, faz login, clica e confere o resultado na tela, testando o sistema inteiro como um usuário faria. Concorre com Cypress e Selenium.
- **Scraping de páginas montadas por JavaScript**: muitos sites chegam com o HTML vazio e montam o conteúdo no navegador. Um `fetch` só vê o HTML vazio; o Playwright executa o JavaScript e vê a página pronta. O exemplo `conteudo-js` mostra isso.
- **Automação**: preencher formulários em sistemas sem API, baixar relatórios, tirar prints e gerar PDFs de páginas.

Este projeto usa a biblioteca `playwright` (a API de automação), e não o `@playwright/test`. O produto aqui é um scraper dentro de uma app Nest, não uma suíte de testes E2E. Os testes do projeto rodam no Jest.

## Conceitos do Playwright

- **Browser**: o navegador em si (um processo do Chromium). Abrir um é caro, por isso o `PlaywrightService` abre um só e o reaproveita.
- **Context**: uma "janela anônima" dentro do browser, com cookies, cache e sessão próprios. Dois contextos não se enxergam, então cada coleta pode ter um contexto limpo sem abrir outro navegador.
- **Page**: uma aba dentro do contexto. É nela que se navega (`page.goto`) e se procura elementos.
- **Locator**: a forma de apontar para elementos (`page.locator('article.product_pod')`). O locator não busca o elemento na hora em que é criado; ele guarda a "receita" e procura quando você age (`click`, `textContent`, `count`). Assim ele sempre vê a página atual.
- **Auto-wait**: antes de agir, o Playwright espera o elemento existir, estar visível e estável, até o `TIMEOUT`. Por isso não se escreve `sleep(2000)` "para a página carregar". O scraper usa `locator.first().waitFor()` para esperar o primeiro item da lista antes de lê-la.
- **Headless**: o navegador roda sem janela, o que é mais rápido e é o que se usa em servidor e CI. Com `HEADLESS=false` (e `SLOW_MO=500`, por exemplo) você vê o navegador trabalhando, o que ajuda muito a aprender e a depurar.

Hierarquia: **browser → context → page → locator**.

## Conceitos do Nest usados

- **Módulo** (`@Module`): agrupa o que pertence junto e declara o que importa e exporta. Exemplos: `PlaywrightModule`, `ScraperModule`, `BancoModule`. A app tem dois módulos raiz, dois pontos de entrada sobre os mesmos módulos de regra:
  - `AppModule`, da CLI, em `src/cli.ts`;
  - `ApiModule`, do servidor, em `src/main.ts`.
- **Provider** (`@Injectable`): uma classe que o Nest cria e entrega a quem precisa: `PlaywrightService`, `ScraperService`, `ColetaService`, `BancoService`, `ExcelService`. Os comandos do nest-commander e os controllers da API também são criados assim.
- **Injeção de dependência**: uma classe pede o que precisa no construtor (`constructor(private readonly banco: BancoService)`) e o Nest entrega. Isso facilita os testes: em `test/rotas.ts` o `PlaywrightService` é trocado por uma versão que responde com páginas salvas em `test/fixtures/`, e o resto do código nem percebe.
- **Lifecycle hooks**: métodos que o Nest chama em momentos da vida da app. O `PlaywrightService` usa o `onModuleDestroy` para fechar o Chromium quando a app fecha. No servidor, `enableShutdownHooks` faz um Ctrl+C rodar esses hooks antes de sair. Assim nenhum navegador fica aberto consumindo memória.
- **ConfigModule** (`@nestjs/config`): lê o `.env` e passa tudo por `validarAmbiente` (`src/config/ambiente.ts`), que converte os textos em `boolean` e `number` e recusa valores inválidos.
- **Controller** (`@Controller`, `@Get`, `@Post`): traduz HTTP para chamadas de serviço. A regra fica nos providers.

## Exemplos na ordem sugerida

Cada exemplo imprime o resultado e termina com uma linha `Conceito: ...`. Rode na ordem:

```bash
npm run cli -- exemplo navegar         # 1
npm run cli -- exemplo ler-textos      # 2
npm run cli -- exemplo clicar-paginar  # 3
npm run cli -- exemplo login           # 4
npm run cli -- exemplo conteudo-js     # 5
```

1. **navegar**: abre books.toscrape.com, mostra o título e salva um print em `prints/navegar.png`. Ensina **browser → context → page** e headless vs headed (rode também com `HEADLESS=false npm run cli -- exemplo navegar`).
2. **ler-textos**: lê títulos e preços com `locator().allTextContents()` e `getAttribute('title')`. Ensina **locators** e a diferença entre o texto visível e um atributo.
3. **clicar-paginar**: clica em `li.next a` e espera a página 2 com `waitForURL()`. Ensina **auto-wait**: esperar uma condição em vez de um tempo fixo.
4. **login**: preenche o formulário de quotes.toscrape.com/login com `fill()`/`click()` e confere se apareceu "Logout". Ensina **interagir** com formulários e conferir o resultado na tela.
5. **conteudo-js**: compara `fetch()` com o Playwright numa página montada por JavaScript. O `fetch` volta sem citações; o Playwright traz todas. Ensina **por que usar um navegador** para fazer scraping.

## Scraper e saídas

```bash
npm run cli -- coletar livros --paginas=2            # 40 livros, salva conforme SAIDA
npm run cli -- coletar livros --paginas=2 --saida=db # só no SQLite
```

- `--paginas` vai de 1 a 50 (padrão 1) e `--saida` aceita `excel`, `db` ou `ambos` (padrão: `SAIDA`). Um valor inválido é recusado **antes** de abrir o navegador.
- **Excel**: `exports/livros_<data>_<hora>.xlsx`, com o cabeçalho em negrito, a primeira linha congelada e as colunas ajustadas. `preco` e `nota` são números de verdade.
- **SQLite**: a tabela `itens_coletados` tem as colunas `id`, `alvo`, `url_origem`, `dados` (JSON), `hash`, `criado_em` e `atualizado_em`.
  - O `hash` é o SHA-256 do link. O banco tem `UNIQUE(alvo, hash)` e a gravação é um *upsert*: rodar a coleta de novo **atualiza** os livros em vez de duplicá-los (`Banco: 0 novos, 40 atualizados`).
  - As tabelas são criadas sozinhas (`synchronize`) só fora de produção. Com `NODE_ENV=production`, o esquema muda só por migration, porque o `synchronize` pode apagar colunas e dados.
- **Falhas**:
  - Se a página 3 cair, os itens das páginas 1 e 2 são salvos e o resumo mostra a URL e o motivo.
  - O Excel e o banco gravam de forma independente: se um falhar, o outro grava mesmo assim.
  - Em qualquer falha, o comando sai com código 1, para um script ou um CI perceber.
- O resumo do fim mostra o alvo, as páginas lidas, os itens coletados, os novos, atualizados e ignorados do banco, o caminho do Excel e a duração.

Para abrir o banco: `sqlite3 data/coletas.sqlite "select id, dados from itens_coletados limit 3"`, ou uma extensão de SQLite do VS Code.

## API

```bash
npm run start   # API em http://localhost:3000 (só nesta máquina)
```

Consultar os itens coletados de um alvo (paginado com `limite`, de 1 a 1000 e padrão 100, e `offset`, padrão 0):

```bash
curl 'http://localhost:3000/itens?alvo=livros'
curl 'http://localhost:3000/itens?alvo=livros&limite=10&offset=20'
```

Resposta: `{ "alvo": "livros", "total": 40, "itens": [{ "id", "alvo", "url_origem", "dados", "criado_em", "atualizado_em" }] }`.

Disparar uma coleta (o corpo é opcional e aceita só `paginas` e `saida`, com as mesmas regras da CLI):

```bash
curl -X POST http://localhost:3000/coletas/livros \
  -H 'Content-Type: application/json' \
  -d '{"paginas": 2, "saida": "db"}'
```

| Código | Quando |
| --- | --- |
| 200 / 201 | Consulta ok / coleta concluída (a resposta traz o resumo) |
| 400 | `alvo`, `limite`, `offset`, `paginas`, `saida` ou o corpo são inválidos |
| 404 | O alvo não existe |
| 409 | Já existe uma coleta desse alvo em andamento |
| 502 | A coleta parou ou uma saída falhou; a resposta mostra o que foi salvo e o motivo |

O POST é **síncrono**: só responde quando a coleta termina (50 páginas levam cerca de 1 minuto). A trava que dá o 409 vale dentro do servidor. Uma coleta pela CLI ao mesmo tempo não é barrada por ela, mas o `UNIQUE` do banco continua impedindo duplicatas. Ctrl+C no servidor fecha o Chromium e o banco antes de sair.

## Como criar um alvo novo

O `ScraperService` não sabe nada de livros. Tudo o que é específico de um site fica na descrição de um alvo.

1. Abra o site no navegador, use o "Inspecionar" e ache o seletor CSS de cada item da lista, de cada campo dentro do item e do link "próxima página".
2. Em `src/scraper/alvos.ts`, crie um objeto do tipo `Alvo` (a interface está em `src/scraper/alvo.ts`), usando o alvo `livros` como modelo:
   - `nome`, `url`, `seletorItens` e `maxPaginas`;
   - `campos`: cada um com `nome` (em snake_case), `seletor`, `tipo` (`texto` ou `atributo`), `atributo` e um `transformar` opcional, por exemplo para converter `"£51.77"` em `51.77`;
   - `campoChave`: o campo que identifica um item (é dele que sai o hash que evita duplicatas);
   - `seletorProxima` (opcional) e `antes` (opcional: um passo antes de abrir a `url`, como fazer login).
3. Registre o alvo no objeto `ALVOS` do mesmo arquivo. Pronto: `npm run cli -- coletar <nome>`, o `GET /itens?alvo=<nome>` e o `POST /coletas/<nome>` já funcionam.
4. Para testar sem internet, salve o HTML da página em `test/fixtures/` e registre-o em `test/rotas.ts`, como foi feito com `test/fixtures/books-pagina-1.html`.

## Roteiro de apresentação

Uma sequência de uns 10 minutos para apresentar o projeto:

1. **O problema** (1 min): "Quero coletar dados de um site, guardar sem duplicar e servir por uma API. O site pode montar o conteúdo com JavaScript, então preciso de um navegador de verdade, e é para isso que serve o Playwright."
2. **O Playwright em 3 frases** (1 min): é uma biblioteca para controlar navegadores por código. O uso mais comum é teste E2E; aqui ele faz scraping. A hierarquia é browser → context → page → locator, com auto-wait.
3. **Demonstração dos exemplos** (2 min): rode `exemplo navegar` com `HEADLESS=false` para mostrar o navegador abrindo, depois `exemplo conteudo-js` para mostrar a diferença entre `fetch` e Playwright.
4. **O scraper** (2 min): rode `coletar livros --paginas=2` e mostre o resumo. Rode de novo e mostre `0 novos, 40 atualizados`. Explique o hash, o `UNIQUE(alvo, hash)` e o upsert. Abra o `.xlsx`.
5. **A API** (1 min): rode `npm run start` e faça o `curl` em `/itens?alvo=livros`. Mostre que a CLI e a API usam o mesmo `ColetaService`.
6. **A organização Nest** (2 min): módulos, providers e injeção de dependência. Mostre como o teste troca o `PlaywrightService` por um que responde com fixtures, e o `onModuleDestroy` fechando o navegador.
7. **Robustez e testes** (1 min):
   - a config validada no início (*fail fast*);
   - a entrada inválida recusada antes de abrir o navegador;
   - a falha no meio que salva o parcial e sai com código 1;
   - o 409 para duas coletas iguais;
   - os testes que rodam sem internet, cada um com o nome do requisito que prova.

Perguntas que costumam aparecer:

- **Por que não só `fetch` + cheerio?** Porque páginas montadas por JavaScript chegam vazias. Quando o site não usa JS, `fetch` é mais leve e é a escolha certa.
- **E se o site mudar o HTML?** Só a descrição do alvo muda (os seletores). Os testes com fixtures mostram na hora o que quebrou.
- **E para rodar todo dia?** O `ColetaService` já é usado por dois pontos de entrada; um job agendado (`@nestjs/schedule`) seria um terceiro, sem mudar a regra.
- **Como evitar ser bloqueado?** Coletar poucas páginas (padrão 1), respeitar o `robots.txt` e os termos do site e não paralelizar contra o mesmo site.
