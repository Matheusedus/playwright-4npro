# API HTTP e README Tasks

**Approved**: 2026-12-20 - user: "ok para as recomendações, tarefas aprovadas"
**Slice gate**: `npm test`
**Run all**: `npm test --silent -- --json 2>/dev/null`
**Build**: `npm run build; npx tsc --noEmit -p tsconfig.json; npm run lint; npm test`

## Slices

- [x] **S1** `GET /itens?alvo=livros` de ponta a ponta: `PORT` na config, `main.ts`, `ApiModule`, `ItensController`, `BancoService.listar` com a conexão protegida contra pedidos simultâneos - API-01, API-02, API-03, API-04, API-05
  Where: `package.json` (`@nestjs/platform-express`, scripts `start`/`start:prod`), `src/config/ambiente.ts` (+ BASE-01/02 com `PORT`), `.env.example`, `src/main.ts`, `src/api/{api.module,itens.controller}.ts`, `src/banco/banco.service.ts`, `test/{modulo-api,servidor}.ts`, `test/cli.ts` (`PORT` em `VARIAVEIS_DA_APP`), `test/conferir-api.sh`, testes `src/api/itens.controller.spec.ts`, `test/servidor.e2e-spec.ts`
- [x] **S2** Erros e paginação do GET: sem alvo, alvo desconhecido, alvo vazio, `limite`/`offset` - API-06, API-07, API-08, API-09, API-10
  Where: `src/api/itens.controller.ts` e seu teste
- [x] **S3** `POST /coletas/:alvo`: `ColetaService` tirado do `ColetarCommand`, `ColetasController`, códigos 201/400/404/502, corpo validado - API-11, API-12, API-13, API-14, API-15, API-19
  Where: `src/scraper/{coleta.service,scraper.module}.ts`, `src/comandos/coletar.command.ts`, `src/api/coletas.controller.ts`, testes `src/scraper/coleta.service.spec.ts`, `src/api/coletas.controller.spec.ts` (os testes COL-* da CLI continuam iguais)
- [x] **S4** Trava por alvo e encerramento: 409, nova coleta depois do fim, sinais do Playwright desligados no servidor, código 0 no SIGINT/SIGTERM sem Chromium sobrando - API-16, API-17, API-18
  Where: `src/scraper/coleta.service.ts`, `src/playwright/playwright.service.ts`, `src/config/ambiente.ts` (`SINAIS_PELO_NEST`), `test/rotas.ts` (`segurar`), testes `src/api/coletas.controller.spec.ts`, `test/servidor.e2e-spec.ts`
- [x] **S5** README em português e o teste que confere o que ele cita - DOC-01, DOC-02, DOC-03
  Where: `README.md`, `test/readme.spec.ts`

## Checks

Conferência contra o site real books.toscrape.com (precisa de internet), num banco só de conferência.

**C1** - Os 40 livros que `coletar livros --paginas=2` gravou voltam no `GET /itens?alvo=livros` do servidor de verdade (API-04)
Proof: `bash test/conferir-api.sh | grep -x 'total=40 links=40'`

## Handoff

**Settled mid-build:** none
**Dispatched:** Verifier at HEAD 510dda8 (sem screens: nenhum critério cita captura) - returned PASS
**Walked:** n/a - sem tela
