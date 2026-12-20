import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rodarCli } from './cli';

describe('npm run cli -- diagnostico', () => {
  it('BASE-10 imprime a config em uso e a versão do Chromium e sai com código 0', async () => {
    // Valores explícitos e diferentes dos padrões: o teste prova que o comando
    // mostra o que está em uso, e não um texto fixo. Variáveis do processo têm
    // prioridade sobre o .env, então um .env local não muda o resultado.
    const resultado = await rodarCli(['diagnostico'], {
      HEADLESS: 'true',
      SLOW_MO: '5',
      TIMEOUT: '15000',
      SAIDA: 'db',
      DB_PATH: 'tmp/teste.sqlite',
    });

    expect(resultado.stderr).toBe('');
    expect(resultado.codigo).toBe(0);
    expect(resultado.stdout).toContain('HEADLESS: true');
    expect(resultado.stdout).toContain('SLOW_MO: 5');
    expect(resultado.stdout).toContain('TIMEOUT: 15000');
    expect(resultado.stdout).toContain('SAIDA: db');
    expect(resultado.stdout).toContain('DB_PATH: tmp/teste.sqlite');
    // A versão vem do próprio navegador (browser.version()), ex.: "161.0.8219.4".
    expect(resultado.stdout).toMatch(/Chromium: \d+\.\d+\.\d+\.\d+/);
  });
});

describe('npm run cli -- diagnostico com .env inválido', () => {
  it('BASE-03 falha na inicialização com a variável e o valor recebido, sem abrir o navegador', async () => {
    const resultado = await rodarCli(['diagnostico'], { HEADLESS: 'talvez' });

    expect(resultado.codigo).not.toBe(0);
    expect(resultado.stderr).toContain('HEADLESS: valor inválido "talvez"');
    // O comando nem chegou a rodar: nada da saída normal foi impressa.
    expect(resultado.stdout).not.toContain('Chromium:');
  });
});

describe('npm run cli -- diagnostico sem o Chromium instalado', () => {
  // Uma pasta vazia no lugar do cache de navegadores simula um PC onde
  // `npx playwright install chromium` nunca rodou. O Playwright só lê
  // PLAYWRIGHT_BROWSERS_PATH quando o processo começa, por isso o teste precisa
  // de um processo novo (a CLI) em vez de mudar a variável aqui dentro.
  let pastaVazia: string;
  beforeAll(() => {
    pastaVazia = mkdtempSync(join(tmpdir(), 'sem-navegador-'));
  });
  afterAll(() => {
    rmSync(pastaVazia, { recursive: true, force: true });
  });

  it('BASE-09 mostra a instrução de instalar o Chromium', async () => {
    const resultado = await rodarCli(['diagnostico'], { PLAYWRIGHT_BROWSERS_PATH: pastaVazia });

    expect(resultado.stderr).toContain('npx playwright install chromium');
  });

  it('BASE-12 imprime a mensagem do erro e sai com código 1 quando o comando falha', async () => {
    const resultado = await rodarCli(['diagnostico'], { PLAYWRIGHT_BROWSERS_PATH: pastaVazia });

    expect(resultado.codigo).toBe(1);
    expect(resultado.stderr).toContain('Chromium não encontrado');
  });

  it('BASE-11 termina o processo sozinho também quando o comando falha', async () => {
    const resultado = await rodarCli(['diagnostico'], { PLAYWRIGHT_BROWSERS_PATH: pastaVazia });

    // Se algo do Playwright ficasse aberto, o processo não sairia e seria morto
    // pelo timeout do rodarCli; aí resultado.encerradoPorTimeout seria true.
    expect(resultado.encerradoPorTimeout).toBe(false);
    expect(resultado.codigo).toBe(1);
  });
});

describe('npm run cli -- diagnostico com sucesso', () => {
  it('BASE-11 fecha o navegador e o processo termina sozinho', async () => {
    const resultado = await rodarCli(['diagnostico']);

    // O comando abriu o Chromium (imprimiu a versão) e mesmo assim o processo
    // saiu sozinho: o navegador foi fechado no onModuleDestroy.
    expect(resultado.stdout).toMatch(/Chromium: \d+/);
    expect(resultado.encerradoPorTimeout).toBe(false);
    expect(resultado.codigo).toBe(0);
  });
});
