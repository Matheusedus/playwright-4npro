import { TestingModule } from '@nestjs/testing';
import { criarModuloColeta } from '../../test/modulo-coleta';
import { ALVOS } from './alvos';
import { ScraperService } from './scraper.service';

describe('ScraperService', () => {
  let modulo: TestingModule | undefined;

  afterEach(async () => {
    await modulo?.close();
    modulo = undefined;
  });

  it('COL-01 coleta 1 página de livros com os campos tratados', async () => {
    modulo = await criarModuloColeta();

    const resultado = await modulo.get(ScraperService).coletar(ALVOS.livros, 1);

    expect(resultado.paginasLidas).toBe(1);
    expect(resultado.erro).toBeUndefined();
    expect(resultado.itens).toHaveLength(20);
    expect(resultado.itens[0]).toEqual({
      urlOrigem: 'https://books.toscrape.com/',
      dados: {
        titulo: 'A Light in the Attic',
        preco: 51.77,
        disponibilidade: 'In stock',
        nota: 3,
        link: 'https://books.toscrape.com/catalogue/a-light-in-the-attic_1000/index.html',
      },
    });
  });
});
