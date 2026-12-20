#!/usr/bin/env bash
# Conferência C1 da feature 4, contra o site real (precisa de internet):
# coleta 2 páginas num banco só de conferência, sobe a API nesse banco e
# imprime quantos itens e quantos links distintos o GET devolveu.
set -euo pipefail
cd "$(dirname "$0")/.."
BANCO=data/conferencia-api.sqlite
PORTA=3917
rm -f "$BANCO"
DB_PATH=$BANCO npm run --silent cli -- coletar livros --paginas=2 --saida=db >/dev/null
DB_PATH=$BANCO PORT=$PORTA node_modules/.bin/ts-node src/main.ts >/dev/null &
SERVIDOR=$!
trap 'kill -INT $SERVIDOR 2>/dev/null; wait $SERVIDOR 2>/dev/null || true' EXIT
for _ in $(seq 60); do
  curl -sf "http://localhost:$PORTA/itens?alvo=livros" >/dev/null 2>&1 && break
  sleep 0.5
done
curl -sf "http://localhost:$PORTA/itens?alvo=livros" | node -e '
let texto = "";
process.stdin.on("data", (parte) => (texto += parte)).on("end", () => {
  const resposta = JSON.parse(texto);
  const links = new Set(resposta.itens.map((item) => item.dados.link));
  console.log(`total=${resposta.total} links=${links.size}`);
});'
