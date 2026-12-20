import { TestingModule } from '@nestjs/testing';
import { ExemploCommand } from '../src/exemplos/exemplo.command';
import { rodarCli } from './cli';
import { criarModuloExemplos } from './modulo-exemplos';

const LISTA = 'Use um destes: navegar, ler-textos, clicar-paginar, login, conteudo-js';

describe('npm run cli -- exemplo', () => {
  it('EX-01 sem nome imprime a lista dos 5 exemplos e sai com código 1', async () => {
    const resultado = await rodarCli(['exemplo']);

    expect(resultado.codigo).toBe(1);
    expect(resultado.stderr).toContain(LISTA);
  });

  it('EX-01 com nome desconhecido imprime a lista dos 5 exemplos e sai com código 1', async () => {
    const resultado = await rodarCli(['exemplo', 'xyz']);

    expect(resultado.codigo).toBe(1);
    expect(resultado.stderr).toContain('Exemplo desconhecido: "xyz"');
    expect(resultado.stderr).toContain(LISTA);
  });
});

describe('ExemploCommand', () => {
  let modulo: TestingModule | undefined;
  let impressas: string[];
  let espiao: jest.SpyInstance;

  beforeEach(() => {
    // O comando escreve com console.log; o espião guarda as linhas em vez de
    // imprimir. O que se confere é o texto impresso, que é o que a spec pede.
    impressas = [];
    espiao = jest.spyOn(console, 'log').mockImplementation((linha: string) => {
      impressas.push(linha);
    });
  });

  afterEach(async () => {
    espiao.mockRestore();
    await modulo?.close();
    modulo = undefined;
  });

  it('EX-02 termina o exemplo com a linha "Conceito: ..." como última linha', async () => {
    modulo = await criarModuloExemplos();

    // Sem erro lançado, o src/cli.ts sai com código 0 (feature 1, BASE-12).
    await expect(modulo.get(ExemploCommand).run(['ler-textos'])).resolves.toBeUndefined();

    expect(impressas.at(-1)).toMatch(/^Conceito: .+/);
    expect(impressas).toContain('1. A Light in the ... | A Light in the Attic | £51.77');
  });
});
