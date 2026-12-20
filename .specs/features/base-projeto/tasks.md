# Base do projeto Tasks

**Approved**: 2026-12-20 - user: "ok para as recomendações, tarefas aprovadas"
**Slice gate**: `npm test`
**Run all**: `npm test --silent -- --json 2>/dev/null`
**Build**: `npm run build; npx tsc --noEmit -p tsconfig.json; npm run lint; npm test`

## Slices

- [x] **S1** `npm run cli -- diagnostico` de ponta a ponta com a config padrão: projeto Nest 12, `validarAmbiente` com padrões, `PlaywrightService` abrindo e fechando o Chromium, comando e `cli.ts` - BASE-01, BASE-05, BASE-07, BASE-10
  Where: `package.json`, `tsconfig*.json`, `nest-cli.json`, `jest.config.ts`, `.oxlintrc.json`, `.gitignore`, `.env.example`, `src/config/ambiente.ts`, `src/app.module.ts`, `src/playwright/*`, `src/comandos/diagnostico.command.ts`, `src/cli.ts`, testes `src/config/ambiente.spec.ts`, `src/playwright/playwright.service.spec.ts`, `test/diagnostico.e2e-spec.ts`
- [x] **S2** Valores do `.env` aplicados e valor inválido barrado na inicialização - BASE-02, BASE-03
  Where: `src/config/ambiente.ts`, `src/config/ambiente.spec.ts`, `test/diagnostico.e2e-spec.ts` (BASE-03 pela CLI real)
- [x] **S3** Ciclo de vida do navegador: nada aberto antes do pedido, um só lançamento para pedidos simultâneos, destroy sem navegador - BASE-04, BASE-06, BASE-08
  Where: `src/playwright/playwright.service.ts`, `src/playwright/playwright.service.spec.ts`
- [x] **S4** Falhas da CLI: Chromium ausente com instrução de instalação, código de saída 1, navegador fechado em sucesso e erro - BASE-09, BASE-11, BASE-12
  Where: `src/playwright/playwright.service.ts`, `src/cli.ts`, `test/diagnostico.e2e-spec.ts` (`PLAYWRIGHT_BROWSERS_PATH` numa pasta vazia, processo filho)

## Handoff

**Settled mid-build:** versionar `.specs/` e a skill (`.claude/`, `skills-lock.json`) no git - user: "ok para as recomendações, tarefas aprovadas"
**Dispatched:** Verifier at HEAD ae5581806fcdc3e11fab8f5a18cf7ca87b7c637c (reescrito de 41e5d55, mesma árvore) (sem screens: nenhum critério cita captura) - returned PASS
**Walked:** n/a - sem tela
