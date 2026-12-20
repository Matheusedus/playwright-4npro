# Exemplos didáticos Tasks

**Approved**: 2026-12-20 - user: "ok para as recomendações, tarefas aprovadas"
**Slice gate**: `npm test`
**Run all**: `npm test --silent -- --json 2>/dev/null`
**Build**: `npm run build; npx tsc --noEmit -p tsconfig.json; npm run lint; npm test`

## Slices

- [x] **S1** `exemplo ler-textos` de ponta a ponta sem internet: comando `exemplo [nome]`, `ExemplosModule`, `abrir()`, rotas de teste com fixtures - EX-01, EX-02, EX-06, EX-14
  Where: `src/exemplos/{exemplo.ts,exemplo.command.ts,exemplos.module.ts,ler-textos.exemplo.ts}`, `src/app.module.ts`, `test/rotas.ts`, `test/fixtures/*`, testes `src/exemplos/ler-textos.exemplo.spec.ts`, `test/exemplo.e2e-spec.ts`
- [x] **S2** `exemplo navegar`: três níveis, título e print - EX-03, EX-04, EX-05, EX-15
  Where: `src/exemplos/navegar.exemplo.ts`, `.gitignore`, teste `src/exemplos/navegar.exemplo.spec.ts`
- [x] **S3** `exemplo clicar-paginar` e `exemplo conteudo-js` - EX-07, EX-10
  Where: `src/exemplos/{clicar-paginar,conteudo-js}.exemplo.ts`, `src/exemplos/buscar-html.ts`, testes `*.exemplo.spec.ts`
- [x] **S4** `exemplo login`: sucesso e falha - EX-08, EX-09, EX-13
  Where: `src/exemplos/login.exemplo.ts`, teste `src/exemplos/login.exemplo.spec.ts`
- [x] **S5** Falha de rede em cada exemplo: mensagem com a URL e navegador fechado - EX-11, EX-12
  Where: os 5 `*.exemplo.ts` e seus testes (`instalarRotas` com `semRede`)

## Checks

Cada exemplo contra o site real (precisa de internet).

**C1** - `navegar` real mostra o título e salva o print (EX-03)
Proof: `npm run cli -- exemplo navegar | grep -F 'Título: All products | Books to Scrape - Sandbox'`

**C2** - `ler-textos` real lista o 1º livro com texto cortado, título e preço (EX-06)
Proof: `npm run cli -- exemplo ler-textos | grep -F 'A Light in the ... | A Light in the Attic | £51.77'`

**C3** - `clicar-paginar` real chega à página 2 (EX-07)
Proof: `npm run cli -- exemplo clicar-paginar | grep -F 'Page 2 of 50'`

**C4** - `login` real entra e vê o Logout (EX-08)
Proof: `npm run cli -- exemplo login | grep -F 'Login OK'`

**C5** - `conteudo-js` real mostra a diferença fetch × Playwright (EX-10)
Proof: `npm run cli -- exemplo conteudo-js | grep -F 'Playwright: 10 citações'`

## Handoff

**Settled mid-build:** none
**Dispatched:** Verifier at HEAD 376b8de82f6ce7581699b0c6d98d3b92fe62199e (sem screens: nenhum critério cita captura) - returned PASS
**Walked:** n/a - sem tela
