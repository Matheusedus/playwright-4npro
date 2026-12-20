# Scraper verification

verified_sha: 7bae5e86ae05abb4ab7a61ddcc3c85d742443e3c
**Verdict**: PASS
**Proofs**: `proofs.md` at 7bae5e8
**Verifier**: independent sub-agent (author != verifier)

Probes were run at HEAD 9775801, which differs from 7bae5e8 only in `.specs/`. They ran from a cwd under `/tmp/verif-scraper` (so `exports/` and the SQLite files landed there), invoking `node_modules/.bin/ts-node --project <repo>/tsconfig.json <repo>/src/cli.ts coletar ...` against the live books.toscrape.com.

## Findings

None - probes: `--paginas=2` run twice with `ambos` (40 rows, 40 distinct hashes, 2nd run `0 novos, 40 atualizados`, exit 0; snake_case schema with UNIQUE(alvo, hash); hash = sha256(link) checked against `sha256sum`; xlsx with 41 rows, bold header, frozen ySplit 1, numeric preco/nota, widths >= longest text); `--paginas=50` (50 pages, 1000 items, 1000 rows, exit 0); `--paginas` = 0/51/1.5/abc/-2/"" and alvo `xyz`/`toString` and `--saida=csv` all refused with exit 1 and no browser; `SAIDA=excel --saida=db` wrote only the DB; `exports` as a file (Excel failed, DB saved, exit 1) and `DB_PATH` as a directory (DB failed, Excel saved, exit 1); `NODE_ENV=production` on a fresh DB (`no such table`, schema not created, exit 1) and on an existing DB (upsert ok, exit 0); `TIMEOUT=50 SAIDA=db` (exit 1, summary with URL and reason); no Playwright Chromium was left running after any run, the failed ones included (`ps -eo cmd | grep -c "[m]s-playwright"` → 0; the only `chrom` processes were the user's own /opt/google/chrome, unchanged before and after).

## Notes

- COL-18 with `TIMEOUT=50` against the real site: the navigation times out before the selector wait, so the message names the URL but not the selector: `Erro na coleta: https://books.toscrape.com/: Não foi possível abrir https://books.toscrape.com/: page.goto: Timeout 50ms exceeded.` (exit 1). The spec's Independent Test (`TIMEOUT=50`, URL + code 1) holds. The selector-not-shown path is covered by `scraper.service.spec.ts` COL-18 with a page that loads. Wording only, so this is a note.
- COL-17: the `N ignorados (sem link)` part is printed only when N > 0 (the comment at `coletar.command.ts:66`). A run with no keyless items doesn't show `0 ignorados`. That reading of "quantos foram ignorados" looks deliberate.
- When the DB is the only output and the collection gathered 0 items (the `TIMEOUT=50` probe), the summary reads `Banco: 0 novos, 0 atualizados`, the empty upsert doesn't crash, and the exit is still 1 because of the collection error.
- `criado_em` and `atualizado_em` are stored in different text formats: `2026-12-20 07:14:38` (the SQLite default) vs `2026-12-20 07:14:43.502` (the explicit Date set in `banco.service.ts`). Both are UTC and sort correctly, so this is cosmetic.
- COL-19 (a page fails after earlier pages were collected) was not probed live, because forcing a mid-run failure on the real site isn't repeatable. The code path in `scraper.service.ts` (catch → `resultado.erro`, outputs still run, throw after the summary) reads correctly, and `coletar.command.spec.ts` / `scraper.service.spec.ts` COL-19 cover it with routes.
- COL-04 can't be reached through the CLI with `livros`, since `--paginas` > 50 is refused and page 50 is the last page. The `--paginas=50` probe stopped cleanly at page 50.
- The repo's `data/` (coletas/conferencia sqlite files) and `exports/` (five xlsx) existed before this verification. The probes didn't touch them, and they are gitignored. `tasks.md` shows as modified in the working tree. The Verifier didn't make that change.
