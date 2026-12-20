# Exemplos verification

verified_sha: 376b8de82f6ce7581699b0c6d98d3b92fe62199e
**Verdict**: PASS
**Proofs**: `proofs.md` at 376b8de
**Verifier**: independent sub-agent (author != verifier)

## Findings

None - one probe at HEAD with the real CLI (`TIMEOUT=50 npm run cli -- exemplo <nome>` for `xyz`, no name, and each of the 5 examples): every run printed the list or `Não foi possível abrir <url>: ...`, exited 1, and left 0 Playwright Chromium processes (N1, N2, EX-01, EX-11, EX-12).

## Notes

- `navegar` writes `prints/navegar.png` relative to the current directory, so running the CLI from outside the repo root puts the print elsewhere; `npm run cli` always runs from the root.
- `login`: when the POST is slow but does not fail and the TIMEOUT runs out, the message is `Login falhou: sem mensagem na página` rather than a network message; this matches EX-09 as written.
- EX-09 (a refused login) cannot be reached against the real site with the fixed `estudante`/`123456` (EX-13); it is covered only by the offline fixtures.
- The unknown-name message is a single line naming the 5 examples, sent to stderr; EX-01 does not specify the stream.
