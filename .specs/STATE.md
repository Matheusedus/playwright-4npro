# STATE

## Decisions

### AD-001
- **Decision**: O scraper e os exemplos usam a biblioteca `playwright` (API de automação) e os testes do projeto rodam no Jest; `@playwright/test` não entra no projeto.
- **Reason**: O produto é um scraper/automação dentro de uma app NestJS, não uma suíte E2E. O usuário pediu: "Playwright (biblioteca oficial `playwright`, não @playwright/test para o scraper)" e "Jest para testes".
- **Trade-off**: Abre mão do runner do Playwright (fixtures, trace viewer, relatórios HTML); o ciclo de vida do navegador é gerenciado à mão no PlaywrightService.
- **Scope**: todas as features
- **Date**: 2026-12-20
- **Status**: active

### AD-002
- **Decision**: Nomes de coluna do banco e chaves do JSON `dados` em snake_case (`url_origem`, `criado_em`, `atualizado_em`, `nome_livro`); no TypeScript as propriedades seguem camelCase e o TypeORM as liga com `@Column({ name: '...' })`.
- **Reason**: Pedido do usuário em 2026-12-20: "atualizado em e criado em e deletado em vamos deixar assim atualizado_em sem camelcase, snakecase acho melhor".
- **Trade-off**: Cada coluna composta precisa do `name` explícito na entidade; a API da feature 4 decide se expõe os nomes da coluna ou da propriedade.
- **Scope**: banco (feature 3) e o que for lido dele (feature 4)
- **Date**: 2026-12-20
- **Status**: active

## Testing

> Do template oficial do Nest 12 (`@nestjs/schematics` 12, `application/files/ts`: `jest.config.ts`, script `test`) e de AD-001 - proposto em 2026-12-20 junto com as fatias de base-projeto.

| Code layer | Test type | Depth | Location | Command |
| --- | --- | --- | --- | --- |
| Função de regra (config, extração) | unit | 1:1 aos critérios; cada caso de erro | `src/**/*.spec.ts` | `npm test -- <file>` |
| Service com Chromium real | integração | 1:1 aos critérios; `page.setContent()`, sem internet | `src/**/*.spec.ts` | `npm test -- <file>` |
| Comando CLI | e2e: processo `ts-node src/cli.ts` real (código de saída, stdout/stderr) ou `CommandTestFactory` | caminho feliz e de erro | `test/*.e2e-spec.ts` | `npm test -- test/` |
| Entidade / config de módulo | nenhum | só o gate de build | - | - |

## Handoff
