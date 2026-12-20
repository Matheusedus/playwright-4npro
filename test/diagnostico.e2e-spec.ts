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
