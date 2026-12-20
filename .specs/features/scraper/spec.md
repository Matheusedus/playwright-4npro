# Scraper com saídas Excel e SQLite Specification

**Approved**: 2026-12-20 - user: "spec e tarefas aprovadas" (reaprovada depois de AD-002 e COL-22; 1ª aprovação: "spec aprovada")

## Problem Statement

Os exemplos da feature 2 mostram um conceito por vez. Falta juntar tudo num scraper de verdade: um alvo descrito em dados (URL, seletores, campos, paginação), um serviço que navega, extrai e pagina, e saídas que guardam o resultado em Excel e num banco SQLite sem duplicar itens quando a coleta roda de novo. É a parte que se apresenta como "o projeto".

## Goals

- [ ] `npm run cli -- coletar livros --paginas=2` traz 40 livros no `.xlsx` e no SQLite.
- [ ] Rodar a mesma coleta de novo não duplica nada no banco.
- [ ] Um alvo novo se cria só descrevendo-o em `src/scraper/alvos.ts`, sem mexer no ScraperService.

## Out of Scope

| Feature | Reason |
| --- | --- |
| API HTTP (`GET /itens`, `POST /coletas/:alvo`) | Feature 4 |
| README e roteiro de apresentação | Feature 4 |
| Um segundo alvo real (ex.: citações com login) | O pedido define só "livros" como primeiro alvo; o gancho `antes` é provado com um alvo de teste |
| Migrations do TypeORM para produção | O pedido diz "synchronize só em dev"; a estratégia de produção fica para quando houver produção |
| Coletas em paralelo ou agendadas | Não pedido |
| Coluna `deletado_em` (soft delete) | Q10: nenhum comando apaga itens; entra como `deletado_em` quando uma exclusão for pedida |

---

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | Duplicar no banco um item que já foi coletado, ao rodar a coleta de novo | COL-12, COL-13 |
| N2 | Alterar o esquema do banco automaticamente (synchronize) fora de desenvolvimento, o que pode apagar colunas e dados | COL-16 |
| N3 | Uma coleta com falha terminar com código 0 ou com um resumo que pareça sucesso | COL-19, COL-20 |
| N4 | Deixar um Chromium aberto depois da coleta, com sucesso ou falha | COL-21 |

## External behavior

| Behavior relied on | Verified by | Evidence |
| --- | --- | --- |
| books.toscrape.com: 20 `article.product_pod` por página, 50 páginas; título em `h3 a[title]`, preço em `.price_color` (`£51.77`), disponibilidade em `.availability` (texto `In stock` cercado de espaços e quebras de linha), nota na classe de `p.star-rating` (`star-rating Three`) | sandbox | 2026-12-20: sonda com Playwright 1.66.1 nas páginas 1, 2 e 50 |
| O `href` do livro é relativo à página: na página 1 `catalogue/a-light-in-the-attic_1000/index.html`, a partir da página 2 `in-her-wake_980/index.html` (a página está em `/catalogue/`) | sandbox | 2026-12-20: sonda |
| A página 50 não tem `li.next a`; as páginas 1 a 49 têm | sandbox | 2026-12-20: sonda (`next: 0` na página 50) |
| `better-sqlite3` 13 exige Node >= 22; a 12.11 aceita Node 20 a 26; o TypeORM 1.1.4 aceita `better-sqlite3` 12 ou 13 e Node 20.19+, 22.13+ ou 24.11+; `@nestjs/typeorm` 12.0.3 aceita TypeORM ^1 e Nest 12 | doc | 2026-12-20: `npm view <pacote> engines peerDependencies` |

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |

**Open questions:** none - all resolved or logged above.

## Answers

- Q1 hash do link e atualizar o item existente em vez de criar outro (recomendado): "ok" - criteria COL-13, COL-14
- Q2 nome do Excel com data e hora, `exports/livros_AAAA-MM-DD_HH-mm-ss.xlsx` (recomendado): "data e hora" - criteria COL-10
- Q3 `preco` número, `nota` 1 a 5, `disponibilidade` texto limpo, `link` absoluto (recomendado): "ok" - criteria COL-01, COL-02, COL-11
- Q4 sem `--paginas` coleta 1 página; `livros` com `maxPaginas` 50; acima do máximo é recusado (recomendado): "ok" - criteria COL-05, COL-06
- Q5 falha no meio salva o já coletado, resumo com o erro e código 1; Excel e banco independentes (recomendado): "Ok" - criteria COL-19, COL-20
- Q6 "dev" = `NODE_ENV` diferente de `production` (recomendado): "Ok" - criteria COL-16
- Q8 nomes de coluna: "Só uma questão no banco as colunas quando se refere a um valor tipo nome do livro pode ser nome_livro, mas atualizado em e criado em e deletado em vamos deixar assim atualizado_em sem camelcase, snakecase acho melhor" - criteria COL-12, COL-13 / AD-002
- Q9 item sem link (chave do hash vazia): não gravar no banco e contar como ignorado no resumo; o Excel mantém todos (recomendado): "ok para as recomendações" - criteria COL-17, COL-22
- Q10 coluna `deletado_em`: não incluir agora; entra em snake_case se uma exclusão for pedida (recomendado): "ok para as recomendações" - Out of Scope
- Q7 gancho `antes` na interface, provado com um alvo de teste nas fixtures (recomendado): "Ok" - criteria COL-08, Out of Scope


## User Stories

### P1: Coletar livros com paginação ⭐ MVP

**User Story**: Como dev, quero rodar `npm run cli -- coletar livros --paginas=N` e receber os livros das N primeiras páginas, com os campos já tratados.

**Why P1**: É o scraper; as saídas e a API dependem dele.

**Acceptance Criteria**:

1. **COL-01** WHEN o ScraperService coleta 1 página do alvo `livros` THEN the system SHALL devolver 20 itens, o 1º com `titulo` `A Light in the Attic`, `preco` `51.77`, `disponibilidade` `In stock`, `nota` `3` e `link` `https://books.toscrape.com/catalogue/a-light-in-the-attic_1000/index.html`.
2. **COL-02** WHEN um item está numa página a partir da 2ª THEN the system SHALL montar o `link` absoluto a partir da URL dessa página (1º livro da página 2: `https://books.toscrape.com/catalogue/in-her-wake_980/index.html`).
3. **COL-03** WHEN o usuário pede `--paginas=2` THEN the system SHALL seguir o link `li.next a` e devolver 40 itens, cada um com a URL da página de onde veio (`urlOrigem`).
4. **COL-04** WHEN a página atual não tem link para a próxima antes de chegar a N THEN the system SHALL parar e devolver o que coletou, sem erro.
5. **COL-05** WHEN `--paginas` não é informado THEN the system SHALL coletar 1 página.
6. **COL-06** IF `--paginas` não for um inteiro de 1 até o `maxPaginas` do alvo (50 para `livros`) THEN the system SHALL recusar com uma mensagem que cita o valor recebido e o máximo, sem abrir o navegador, e sair com código 1.
7. **COL-07** IF o nome do alvo não existir THEN the system SHALL imprimir a lista de alvos disponíveis e sair com código 1.
8. **COL-08** WHERE um alvo define o gancho `antes` THEN the system SHALL executá-lo com a página antes de abrir a `url` do alvo.
9. **COL-09** The ScraperService SHALL ter a extração testada com `page.setContent()` e um HTML de exemplo, sem internet.

**Independent Test**: `coletar livros --paginas=2` e ver 40 itens no resumo.

---

### P1: Salvar em Excel ⭐ MVP

**User Story**: Como dev, quero um `.xlsx` legível com os itens coletados.

**Acceptance Criteria**:

1. **COL-10** WHERE a saída é `excel` ou `ambos` THEN the system SHALL criar `exports/<alvo>_<AAAA-MM-DD_HH-mm-ss>.xlsx`, criando a pasta se preciso, com uma linha de cabeçalho com os nomes dos campos na ordem do alvo e uma linha por item.
2. **COL-11** WHERE a saída é `excel` ou `ambos` THEN the system SHALL deixar o cabeçalho em negrito, a 1ª linha congelada e cada coluna com largura de pelo menos o maior texto dela (cabeçalho incluído), com `preco` e `nota` gravados como números.

**Independent Test**: abrir o `.xlsx` e ver 40 linhas abaixo do cabeçalho.

---

### P1: Salvar no SQLite sem duplicar ⭐ MVP

**User Story**: Como dev, quero guardar os itens num banco e poder rodar a coleta de novo sem duplicar.

**Acceptance Criteria**:

1. **COL-12** WHERE a saída é `db` ou `ambos` THEN the system SHALL gravar cada item na tabela `itens_coletados` com as colunas `id`, `alvo`, `url_origem`, `dados` (JSON com os campos), `hash`, `criado_em` e `atualizado_em` (nomes de coluna em snake_case), no arquivo `DB_PATH`, criando a pasta se preciso.
2. **COL-13** WHEN um item com o mesmo `hash` já existe no mesmo alvo THEN the system SHALL atualizar `dados`, `url_origem` e `atualizado_em` dessa linha em vez de criar outra (rodar `coletar livros --paginas=2` duas vezes deixa 40 linhas).
3. **COL-14** The system SHALL calcular o `hash` como SHA-256 do `link` do item e garantir no banco que o par (`alvo`, `hash`) é único.
4. **COL-15** WHEN `--saida` é informado THEN the system SHALL usá-lo no lugar de `SAIDA` do `.env`; IF `--saida` não for `excel`, `db` ou `ambos` THEN the system SHALL recusar com a lista de valores aceitos e sair com código 1.
5. **COL-22** IF um item vier com o campo-chave (`link`) vazio THEN the system SHALL não gravá-lo no banco, contá-lo como ignorado no resumo (`2 ignorados (sem link)`) e mantê-lo no Excel.
6. **COL-16** WHILE `NODE_ENV` for diferente de `production` the system SHALL criar e atualizar o esquema do banco automaticamente (synchronize); WHEN `NODE_ENV` é `production` THEN the system SHALL não alterar o esquema.

**Independent Test**: rodar `coletar livros --paginas=2 --saida=db` duas vezes e contar 40 linhas.

---

### P1: Resumo e falhas ⭐ MVP

**User Story**: Como dev, quero saber no fim o que foi coletado e salvo, e ver claramente quando algo deu errado.

**Acceptance Criteria**:

1. **COL-17** WHEN a coleta termina THEN the system SHALL imprimir um resumo com o alvo, as páginas lidas, os itens coletados, quantos itens eram novos, quantos foram atualizados e quantos foram ignorados por não terem a chave no banco (quando salvou no banco), o caminho do Excel (quando salvou em Excel) e a duração em segundos.
2. **COL-18** IF a página do alvo não mostrar o seletor dos itens até o `TIMEOUT` THEN the system SHALL falhar com uma mensagem que cita a URL e o seletor.
3. **COL-19** IF uma página falhar depois de outras terem sido coletadas THEN the system SHALL salvar os itens já coletados nas saídas pedidas, imprimir o resumo com a URL e o motivo da falha e sair com código 1.
4. **COL-20** IF uma das saídas falhar THEN the system SHALL ainda gravar a outra, imprimir no resumo qual falhou e por quê e sair com código 1.
5. **COL-21** WHEN a coleta termina, com sucesso ou falha THEN the system SHALL ter fechado o navegador antes de o processo sair.

**Independent Test**: rodar com `TIMEOUT=50` e ver a mensagem com a URL e o código 1.

---

## Sources

- Pedido do usuário colado no chat em 2026-12-20, "Parte 2 — Scraper completo": PlaywrightService, alvos tipados em `src/scraper/alvos.ts` (interface Alvo: url, seletor dos itens, campos texto/atributo, paginação, max páginas, gancho opcional `antes` para login), primeiro alvo "livros" (título, preço, disponibilidade, nota, link absoluto), ScraperService (navega, espera os itens, extrai com locators, segue a paginação), ExcelService (`exports/<alvo>_<data>.xlsx`, cabeçalho em negrito, linha congelada, colunas ajustadas), BancoService, entidade ItemColetado (tabela `itens_coletados`: id, alvo, urlOrigem, dados JSON, hash único por alvo, datas; synchronize só em dev), comando `coletar <alvo> --saida=excel|db|ambos --paginas=N` com resumo, "Teste Jest do ScraperService com page.setContent() e um HTML de exemplo (sem internet)"; critério geral "`coletar livros --paginas=2` traz 40 livros no .xlsx e no SQLite; rodar de novo não duplica"; e "pode seguir para a feature 3".
- Features 1 e 2: `PlaywrightService`, config (`SAIDA`, `DB_PATH`, `TIMEOUT`), CLI com código de saída, `page.route()` e fixtures em `test/fixtures/`.
