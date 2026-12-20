import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Workbook } from 'exceljs';
import { ALVOS } from '../scraper/alvos';
import { ItemExtraido } from '../scraper/scraper.service';
import { ExcelService } from './excel.service';

const ITENS: ItemExtraido[] = [
  {
    urlOrigem: 'https://books.toscrape.com/',
    dados: { titulo: 'A Light in the Attic', preco: 51.77, disponibilidade: 'In stock', nota: 3, link: 'https://books.toscrape.com/catalogue/a-light-in-the-attic_1000/index.html' },
  },
  {
    urlOrigem: 'https://books.toscrape.com/',
    dados: { titulo: 'Tipping the Velvet', preco: 53.74, disponibilidade: 'In stock', nota: 1, link: 'https://books.toscrape.com/catalogue/tipping-the-velvet_999/index.html' },
  },
];

describe('ExcelService', () => {
  const pastaOriginal = process.cwd();
  let pasta: string;

  // exports/ é relativo à pasta atual: cada teste roda numa pasta vazia.
  beforeEach(() => {
    pasta = mkdtempSync(join(tmpdir(), 'excel-'));
    process.chdir(pasta);
  });
  afterEach(() => {
    process.chdir(pastaOriginal);
    rmSync(pasta, { recursive: true, force: true });
  });

  async function ler(caminho: string) {
    const planilha = new Workbook();
    await planilha.xlsx.readFile(join(pasta, caminho));
    return planilha.getWorksheet('livros')!;
  }

  it('COL-10 cria exports/<alvo>_<data_hora>.xlsx com o cabeçalho dos campos e uma linha por item', async () => {
    // Mês 11 = dezembro (no Date do JavaScript os meses começam em 0).
    const caminho = await new ExcelService().salvar(ALVOS.livros, ITENS, new Date(2026, 11, 20, 15, 30, 45));

    expect(caminho).toBe('exports/livros_2026-12-20_15-30-45.xlsx');
    const aba = await ler(caminho);
    expect(aba.getRow(1).values).toEqual([undefined, 'titulo', 'preco', 'disponibilidade', 'nota', 'link']);
    expect(aba.rowCount).toBe(3);
    expect(aba.getRow(2).getCell(1).value).toBe('A Light in the Attic');
    expect(aba.getRow(3).getCell(1).value).toBe('Tipping the Velvet');
  });
});
