# base-projeto proofs

**HEAD**: ed41b73
**Tree**: clean
**Shell**: /usr/bin/bash -o pipefail
**Result**: 4 pass, 13 fail

| Check | Proof | Result |
| --- | --- | --- |
| BASE-01 | `(none)` | **no test names it** - name a test after the requirement |
| BASE-02 | `(none)` | **no test names it** - name a test after the requirement |
| BASE-03 | `(none)` | **no test names it** - name a test after the requirement |
| BASE-04 | `(none)` | **no test names it** - name a test after the requirement |
| BASE-05 | `(none)` | **no test names it** - name a test after the requirement |
| BASE-06 | `(none)` | **no test names it** - name a test after the requirement |
| BASE-07 | `(none)` | **no test names it** - name a test after the requirement |
| BASE-08 | `(none)` | **no test names it** - name a test after the requirement |
| BASE-09 | `(none)` | **no test names it** - name a test after the requirement |
| BASE-10 | `(none)` | **no test names it** - name a test after the requirement |
| BASE-11 | `(none)` | **no test names it** - name a test after the requirement |
| BASE-12 | `(none)` | **no test names it** - name a test after the requirement |
| Run all | `npm test --silent -- --json 2>/dev/null (Jest 30 não lista os testes com --verbose fora de um terminal; o JSON` | **fail** - exit 2 |
| Build | `npm run build` | pass |
| Build | `npx tsc --noEmit -p tsconfig.json` | pass |
| Build | `npm run lint` | pass |
| Build | `npm test` | pass |

## Output

`Run all` - exit 2

```
/usr/bin/bash: -c: linha 1: encontrado EOF inesperado enquanto procurava por ``' correspondente
```
