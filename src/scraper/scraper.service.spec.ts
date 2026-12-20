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

  it('COL-02 monta o link absoluto a partir da URL da página 2', async () => {
    modulo = await criarModuloColeta();

    const { itens } = await modulo.get(ScraperService).coletar(ALVOS.livros, 2);

    // Na página 2 o href é só "in-her-wake_980/index.html" (relativo a /catalogue/).
    expect(itens[20].dados.titulo).toBe('In Her Wake');
    expect(itens[20].dados.link).toBe('https://books.toscrape.com/catalogue/in-her-wake_980/index.html');
  });

  it('COL-03 segue a próxima página e devolve 40 itens, cada um com a URL de onde veio', async () => {
    modulo = await criarModuloColeta();

    const resultado = await modulo.get(ScraperService).coletar(ALVOS.livros, 2);

    expect(resultado.paginasLidas).toBe(2);
    expect(resultado.itens).toHaveLength(40);
    expect(resultado.itens.slice(0, 20).every((i) => i.urlOrigem === 'https://books.toscrape.com/')).toBe(true);
    expect(resultado.itens.slice(20).every((i) => i.urlOrigem === 'https://books.toscrape.com/catalogue/page-2.html')).toBe(
      true,
    );
  });

  it('COL-04 para sem erro na última página do site, antes de chegar a N', async () => {
    modulo = await criarModuloColeta();
    // A página 50 é a última: não tem o link "next".
    const ultimaPagina = { ...ALVOS.livros, url: 'https://books.toscrape.com/catalogue/page-50.html' };

    const resultado = await modulo.get(ScraperService).coletar(ultimaPagina, 3);

    expect(resultado.erro).toBeUndefined();
    expect(resultado.paginasLidas).toBe(1);
    expect(resultado.itens).toHaveLength(20);
    expect(resultado.itens[0].dados.titulo).toBe('Frankenstein');
  });
});
