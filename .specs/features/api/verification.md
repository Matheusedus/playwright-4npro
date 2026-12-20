# API verification

verified_sha: 510dda893679557227afc381593f39d93c3ad431
**Verdict**: PASS
**Proofs**: `proofs.md` at 510dda8
**Verifier**: independent sub-agent (author != verifier)

Probes ran at HEAD 92eb97f (only `.specs/` after 510dda8), servidor via `PORT=39xx DB_PATH=/tmp/vapi/*.sqlite node_modules/.bin/ts-node --project <repo>/tsconfig.json <repo>/src/main.ts` com cwd `/tmp/vapi`, contra o books.toscrape.com real.

## Findings

None - probes: GET /itens (sem alvo, alvo desconhecido, banco vazio, limite 0/1001, offset -1, limite=5&offset=38 → ids [39,40], 40 links distintos depois de POST 2 páginas, chaves sem `hash`, ordem por id); POST /coletas (paginas 0/2.5/"1e1"/true/99 chunked, saida "x", chave `pagnas`, `[]`, `null`, `"abc"`, `{`, urlencoded, text/plain, alvo `nada`/`toString`: todos 400/404 com 0 processos ms-playwright); POST 2 páginas ambos → 201 com 40 itens, banco e excel; 2º POST concorrente → 409; POST sem corpo depois → 201; DB_PATH em diretório só-leitura → 502 com `banco: { falhou }`; SIGINT no pid durante coleta → exit 0 em 0,1 s e 0 Chromium; SIGTERM com navegador ocioso → exit 0, 0 Chromium; SIGINT ao grupo (Ctrl+C) no node → exit 0, 0 Chromium; PORT=0 e PORT=abc → mensagem do .env e exit 1; `npm run cli -- coletar livros --paginas=2 --saida=db` → 40 novos, exit 0; README conferido contra package.json, exemplos, .env.example e src/scraper.

## Notes

- API-19: um corpo `application/json` que o body-parser do Express recusa (`null`, `"abc"`, `{`) dá 400 e não abre o navegador, mas com o corpo padrão do Nest `{"message":"Unexpected token 'n', \"null\" is not valid JSON","error":"Bad Request","statusCode":400}` em vez de `{ "mensagem": "Corpo inválido: ..." }`. Código e recusa corretos; só a mensagem/forma do corpo difere do critério.
- Um POST em andamento quando o servidor recebe SIGINT/SIGTERM responde `500 {"statusCode":500,"message":"Internal server error"}` (o navegador é fechado debaixo da coleta). A spec não define essa resposta; o encerramento em si cumpre API-18.
- Com `npm run start` e Ctrl+C ao grupo de processos, o `npm` sai com 130 (comportamento do npm ao receber SIGINT); o processo node do servidor sai com 0 e não sobra Chromium.
- `GET /itens` com o banco impossível de abrir (diretório só-leitura) responde 500 genérico; não especificado. O erro também não aparece no log apesar de `useLogger(['error','warn'])`.
- Com `DB_PATH` sob `/proc`, o `mkdir({ recursive: true })` do Node nunca resolve e o POST/GET ficam pendurados; é um caso do Node em /proc, não um caminho realista (com diretório só-leitura o 502 sai normalmente). SIGTERM ainda encerrou o servidor e fechou o Chromium.
- A trava do 409 é por processo (documentado no README e no código): CLI e API simultâneas não se barram.
