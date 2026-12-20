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
});
