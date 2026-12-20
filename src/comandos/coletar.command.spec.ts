import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TestingModule } from '@nestjs/testing';
import { Workbook } from 'exceljs';
import type { Browser } from 'playwright';
import { DataSource } from 'typeorm';
import { capturarConsole, criarModuloColeta } from '../../test/modulo-coleta';
import { novoRegistro, paginaComDoisSemLink } from '../../test/rotas';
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

  it('COL-19 falha no meio: salva o já coletado nas saídas, resume com a URL e o motivo e termina em erro', async () => {
    const dbPath = join(pasta, 'teste.sqlite');
    modulo = await criarModuloColeta({
      ambiente: { DB_PATH: dbPath },
      rotas: { semRedePara: ['https://books.toscrape.com/catalogue/page-2.html'] },
    });

    await expect(modulo.get(ColetarCommand).run(['livros'], { saida: 'ambos', paginas: '3' })).rejects.toThrow(
      'Coleta incompleta',
    );

    expect(saida.linhas).toContain('  Itens coletados: 20');
    expect(saida.linhas).toContain(`  Banco: 20 novos, 0 atualizados (${dbPath})`);
    expect(readdirSync(join(pasta, 'exports'))).toHaveLength(1);
    const linhaErro = saida.linhas.find((linha) => linha.startsWith('  Erro na coleta: '));
    expect(linhaErro).toContain('https://books.toscrape.com/catalogue/page-2.html: Não foi possível abrir');
    // O resumo saiu inteiro antes do erro.
    expect(saida.linhas.at(-1)).toMatch(/^ {2}Duração: /);
  });

  it('COL-20 o Excel falha e o banco grava mesmo assim; o resumo diz qual falhou e por quê', async () => {
    const dbPath = join(pasta, 'teste.sqlite');
    // Um arquivo chamado "exports" impede criar a pasta exports/.
    writeFileSync(join(pasta, 'exports'), '');
    modulo = await criarModuloColeta({ ambiente: { DB_PATH: dbPath } });

    await expect(modulo.get(ColetarCommand).run(['livros'], { saida: 'ambos' })).rejects.toThrow(
      'Coleta incompleta: Excel falhou',
    );

    expect(saida.linhas).toContain(`  Banco: 20 novos, 0 atualizados (${dbPath})`);
    expect(saida.linhas.find((linha) => linha.startsWith('  Excel: '))).toMatch(/^ {2}Excel: falhou - .*EEXIST/);
  });

  it('COL-20 o banco falha e o Excel grava mesmo assim; o resumo diz qual falhou e por quê', async () => {
    // A pasta do banco não pode ser criada: no caminho há um arquivo comum.
    writeFileSync(join(pasta, 'arquivo'), '');
    modulo = await criarModuloColeta({ ambiente: { DB_PATH: join(pasta, 'arquivo', 'teste.sqlite') } });

    await expect(modulo.get(ColetarCommand).run(['livros'], { saida: 'ambos' })).rejects.toThrow(
      'Coleta incompleta: Banco falhou',
    );

    expect(readdirSync(join(pasta, 'exports'))).toHaveLength(1);
    expect(saida.linhas.find((linha) => linha.startsWith('  Banco: '))).toMatch(/^ {2}Banco: falhou - .*EEXIST/);
  });

  it('COL-21 com sucesso ou falha, a página da coleta é fechada e o navegador fecha com a app', async () => {
    const registro = novoRegistro();
    modulo = await criarModuloColeta({
      registro,
      rotas: { semRedePara: ['https://books.toscrape.com/catalogue/page-2.html'] },
    });
    const comando = modulo.get(ColetarCommand);

    await comando.run(['livros'], { saida: 'excel' });
    await expect(comando.run(['livros'], { saida: 'excel', paginas: '2' })).rejects.toThrow('Coleta incompleta');

    expect(registro.paginas).toHaveLength(2);
    for (const pagina of registro.paginas) expect(pagina.isClosed()).toBe(true);
    const navegador: Browser | null = registro.paginas[0].context().browser();
    await modulo.close();
    modulo = undefined;
    expect(navegador?.isConnected()).toBe(false);
  });

  it('COL-22 itens sem link ficam fora do banco, contam como ignorados e continuam no Excel', async () => {
    const dbPath = join(pasta, 'teste.sqlite');
    modulo = await criarModuloColeta({
      ambiente: { DB_PATH: dbPath },
      rotas: { corpos: { 'https://books.toscrape.com/': paginaComDoisSemLink() } },
    });

    await modulo.get(ColetarCommand).run(['livros'], { saida: 'ambos' });

    expect(saida.linhas).toContain(`  Banco: 18 novos, 0 atualizados, 2 ignorados (sem link) (${dbPath})`);
    expect(await modulo.get(DataSource).query('SELECT COUNT(*) AS total FROM itens_coletados')).toEqual([{ total: 18 }]);
    const [arquivo] = readdirSync(join(pasta, 'exports'));
    const planilha = new Workbook();
    await planilha.xlsx.readFile(join(pasta, 'exports', arquivo));
    // Cabeçalho + 20 livros: o Excel guarda tudo o que foi coletado.
    expect(planilha.getWorksheet('livros')!.rowCount).toBe(21);
  });
});

