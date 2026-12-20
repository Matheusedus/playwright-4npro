import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NOMES_EXEMPLOS } from '../src/exemplos/exemplo';

const RAIZ = join(__dirname, '..');
const README = readFileSync(join(RAIZ, 'README.md'), 'utf-8');

// O README é a porta de entrada do projeto: um comando que não existe ou um
// arquivo que mudou de lugar faz quem está aprendendo travar no primeiro passo.
// Este teste quebra quando o código muda e o README fica para trás.
describe('README.md', () => {
  it('DOC-01 tem as seções pedidas, em português', () => {
    const secoes = [...README.matchAll(/^## (.+)$/gm)].map((achado) => achado[1].trim());

    expect(secoes).toEqual([
      'Instalação',
      'O que é o Playwright e para que serve',
      'Conceitos do Playwright',
      'Conceitos do Nest usados',
      'Exemplos na ordem sugerida',
      'Scraper e saídas',
      'API',
      'Como criar um alvo novo',
      'Roteiro de apresentação',
    ]);
    expect(README).toContain('npx playwright install chromium');
    for (const termo of ['E2E', 'JavaScript', 'Automação', 'Browser', 'Context', 'Page', 'Locator', 'Auto-wait', 'Headless']) {
      expect(README).toContain(termo);
    }
    for (const termo of ['Módulo', 'Provider', 'Injeção de dependência', 'Lifecycle hooks']) {
      expect(README).toContain(termo);
    }
    expect(README).toMatch(/curl[^\n]*\/itens\?alvo=livros/);
    expect(README).toMatch(/curl -X POST[^\n]*\/coletas\/livros/);
  });

  it('DOC-02 cita só scripts npm, exemplos e variáveis que existem', () => {
    const pacote = JSON.parse(readFileSync(join(RAIZ, 'package.json'), 'utf-8')) as { scripts: Record<string, string> };
    const scripts = [...README.matchAll(/npm run ([\w:-]+)/g)].map((achado) => achado[1]);
    expect(scripts.length).toBeGreaterThan(0);
    for (const script of scripts) expect(Object.keys(pacote.scripts)).toContain(script);

    const exemplos = [...README.matchAll(/npm run cli -- exemplo ([\w-]+)/g)].map((achado) => achado[1]);
    expect([...new Set(exemplos)].sort()).toEqual([...NOMES_EXEMPLOS].sort());

    // Variáveis do .env.example, incluindo as documentadas em comentário (# NOME=...).
    const envExemplo = readFileSync(join(RAIZ, '.env.example'), 'utf-8');
    const documentadas = new Set([...envExemplo.matchAll(/^#?\s*([A-Z][A-Z_]+)=/gm)].map((achado) => achado[1]));
    const citadas = [...README.matchAll(/\b([A-Z][A-Z_]{2,})=/g)].map((achado) => achado[1]);
    expect(citadas.length).toBeGreaterThan(0);
    for (const variavel of citadas) expect(documentadas).toContain(variavel);
  });

  it('DOC-03 cita só arquivos do repositório que existem', () => {
    const caminhos = [...README.matchAll(/`((?:src|test)\/[^`\s]*|\.env\.example)`/g)].map((achado) => achado[1]);
    expect(caminhos).toEqual(expect.arrayContaining(['src/scraper/alvos.ts', 'src/scraper/alvo.ts']));
    for (const caminho of caminhos) expect({ caminho, existe: existsSync(join(RAIZ, caminho)) }).toEqual({ caminho, existe: true });
  });
});
