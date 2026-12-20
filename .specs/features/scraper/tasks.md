# Scraper com saídas Excel e SQLite Tasks

**Approved**: 2026-12-20 - user: "spec e tarefas aprovadas"
**Slice gate**: `npm test`
**Run all**: `npm test --silent -- --json 2>/dev/null`
**Build**: `npm run build; npx tsc --noEmit -p tsconfig.json; npm run lint; npm test`

## Slices

- [x] **S1** `coletar livros` de ponta a ponta com 1 página e saída Excel: tipos do alvo, `ALVOS.livros`, `extrairItens`, `ScraperService`, `ExcelService`, `ColetarCommand` - COL-01, COL-05, COL-09, COL-10
  Where: `package.json` (`exceljs`), `src/scraper/{alvo,alvos,extrair,scraper.service,scraper.module}.ts`, `src/saidas/excel.service.ts`, `src/comandos/coletar.command.ts`, `src/app.module.ts`, `.gitignore` (`exports/`, `data/`), testes `src/scraper/*.spec.ts`, `src/saidas/excel.service.spec.ts`
- [x] **S2** Paginação: link absoluto, N páginas, fim do site e limite de `--paginas` - COL-02, COL-03, COL-04, COL-06
  Where: `src/scraper/scraper.service.ts`, `src/comandos/coletar.command.ts`, `test/rotas.ts` (fixture `books-pagina-50.html`), `test/coletar.e2e-spec.ts`
- [x] **S3** Banco SQLite sem duplicar: entidade, `opcoesBanco`, `BancoService` com upsert, `NODE_ENV` na config - COL-12, COL-13, COL-14, COL-16
  Where: `package.json` (`@nestjs/typeorm`, `typeorm`, `better-sqlite3`), `src/banco/*`, `src/config/ambiente.ts`, testes `src/banco/*.spec.ts`
- [x] **S4** Opções e resumo do comando: alvo desconhecido, `--saida`, formatação do Excel, resumo completo - COL-07, COL-11, COL-15, COL-17
  Where: `src/comandos/coletar.command.ts`, `src/saidas/excel.service.ts`, testes `src/comandos/coletar.command.spec.ts`, `test/coletar.e2e-spec.ts`
- [x] **S5** Falhas: itens que não aparecem, falha no meio, saída que falha, navegador fechado - COL-18, COL-19, COL-20, COL-21
  Where: `src/scraper/scraper.service.ts`, `src/comandos/coletar.command.ts` e seus testes
- [x] **S6** Gancho `antes` e item sem link - COL-08, COL-22
  Where: `src/scraper/scraper.service.ts`, `src/banco/banco.service.ts`, testes com um alvo de teste que faz login nas fixtures

## Checks

Coleta real contra books.toscrape.com (precisa de internet), num banco só de conferência.

**C1** - 2 páginas reais viram 40 livros no Excel e no SQLite (COL-03)
Proof: `rm -f data/conferencia.sqlite && DB_PATH=data/conferencia.sqlite npm run cli -- coletar livros --paginas=2 --saida=ambos | grep -F 'Banco: 40 novos, 0 atualizados'`

**C2** - Rodar a coleta real duas vezes não duplica: 40 linhas no banco (COL-13)
Proof: `rm -f data/conferencia2.sqlite && DB_PATH=data/conferencia2.sqlite npm run cli -- coletar livros --paginas=2 --saida=db >/dev/null && DB_PATH=data/conferencia2.sqlite npm run cli -- coletar livros --paginas=2 --saida=db | grep -F 'Banco: 0 novos, 40 atualizados' && node -e "const D=require('better-sqlite3');console.log(new D('data/conferencia2.sqlite').prepare('select count(*) c from itens_coletados').get().c)" | grep -x 40`

## Handoff

**Settled mid-build:** none
**Dispatched:** Verifier at HEAD 7bae5e86ae05abb4ab7a61ddcc3c85d742443e3c (sem screens: nenhum critério cita captura) - returned PASS
**Walked:** n/a - sem tela
