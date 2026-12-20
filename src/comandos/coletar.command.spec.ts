import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TestingModule } from '@nestjs/testing';
import { capturarConsole, criarModuloColeta } from '../../test/modulo-coleta';
import { novoRegistro } from '../../test/rotas';
import { ColetarCommand } from './coletar.command';

describe('ColetarCommand', () => {
  let modulo: TestingModule | undefined;
  let saida: ReturnType<typeof capturarConsole>;
  const pastaOriginal = process.cwd();
  let pasta: string;

  // O comando grava em exports/ (relativo à pasta atual): pasta temporária.
  beforeEach(() => {
    pasta = mkdtempSync(join(tmpdir(), 'coletar-'));
    process.chdir(pasta);
    saida = capturarConsole();
  });

  afterEach(async () => {
    saida.restaurar();
    process.chdir(pastaOriginal);
    rmSync(pasta, { recursive: true, force: true });
    await modulo?.close();
    modulo = undefined;
  });

  it('COL-05 sem --paginas coleta 1 página', async () => {
    modulo = await criarModuloColeta();

    await modulo.get(ColetarCommand).run(['livros'], { saida: 'excel' });

    expect(saida.linhas).toContain('  Páginas lidas: 1');
    expect(saida.linhas).toContain('  Itens coletados: 20');
  });

  it.each(['0', '51', 'abc', '1.5', '-2'])(
    'COL-06 recusa --paginas=%s citando o valor e o máximo, sem abrir o navegador',
    async (valor) => {
      const registro = novoRegistro();
      modulo = await criarModuloColeta({ registro });

      await expect(modulo.get(ColetarCommand).run(['livros'], { paginas: valor, saida: 'excel' })).rejects.toThrow(
        `--paginas inválido: "${valor}" (use um inteiro de 1 a 50)`,
      );
      // Nenhuma página foi pedida ao PlaywrightService: o navegador nem abriu.
      expect(registro.paginas).toHaveLength(0);
    },
  );

  it('COL-07 recusa um alvo desconhecido listando os alvos disponíveis, sem abrir o navegador', async () => {
    const registro = novoRegistro();
    modulo = await criarModuloColeta({ registro });

    await expect(modulo.get(ColetarCommand).run(['filmes'], {})).rejects.toThrow(
      'Alvo desconhecido: "filmes". Alvos disponíveis: livros',
    );
    expect(registro.paginas).toHaveLength(0);
  });

  it('COL-15 --saida=excel vence SAIDA=db do .env', async () => {
    modulo = await criarModuloColeta({ ambiente: { SAIDA: 'db' } });

    await modulo.get(ColetarCommand).run(['livros'], { saida: 'excel' });

    expect(saida.linhas.some((linha) => linha.startsWith('  Excel: exports/livros_'))).toBe(true);
    expect(saida.linhas.some((linha) => linha.startsWith('  Banco:'))).toBe(false);
  });

  it('COL-15 sem --saida usa SAIDA do .env', async () => {
    modulo = await criarModuloColeta({ ambiente: { SAIDA: 'db', DB_PATH: join(pasta, 'teste.sqlite') } });

    await modulo.get(ColetarCommand).run(['livros'], {});

    expect(saida.linhas.some((linha) => linha.startsWith('  Banco:'))).toBe(true);
    expect(saida.linhas.some((linha) => linha.startsWith('  Excel:'))).toBe(false);
  });

  it('COL-15 recusa --saida fora de excel, db e ambos, sem abrir o navegador', async () => {
    const registro = novoRegistro();
    modulo = await criarModuloColeta({ registro });

    await expect(modulo.get(ColetarCommand).run(['livros'], { saida: 'csv' })).rejects.toThrow(
      '--saida inválida: "csv" (use excel, db ou ambos)',
    );
    expect(registro.paginas).toHaveLength(0);
  });

  it('COL-17 imprime o resumo com alvo, páginas, itens, novos e atualizados, Excel e duração', async () => {
    const dbPath = join(pasta, 'teste.sqlite');
    modulo = await criarModuloColeta({ ambiente: { DB_PATH: dbPath } });

    await modulo.get(ColetarCommand).run(['livros'], { saida: 'ambos', paginas: '2' });

    expect(saida.linhas[0]).toBe('Resumo da coleta');
    expect(saida.linhas).toContain('  Alvo: livros');
    expect(saida.linhas).toContain('  Páginas lidas: 2');
    expect(saida.linhas).toContain('  Itens coletados: 40');
    expect(saida.linhas).toContain(`  Banco: 40 novos, 0 atualizados (${dbPath})`);
    expect(saida.linhas.some((linha) => /^ {2}Excel: exports\/livros_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.xlsx$/.test(linha))).toBe(true);
    expect(saida.linhas.some((linha) => /^ {2}Duração: \d+\.\d s$/.test(linha))).toBe(true);
  });
});
