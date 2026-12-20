import { TestingModule } from '@nestjs/testing';
import { capturarSaida, criarModuloExemplos } from '../../test/modulo-exemplos';
import { ClicarPaginarExemplo } from './clicar-paginar.exemplo';

describe('exemplo clicar-paginar', () => {
  let modulo: TestingModule | undefined;

  afterEach(async () => {
    await modulo?.close();
    modulo = undefined;
  });

  it('EX-07 clica em next, espera a URL da página 2 e imprime URL, posição e 1º livro', async () => {
    modulo = await criarModuloExemplos();
    const { linhas, saida } = capturarSaida();

    await modulo.get(ClicarPaginarExemplo).executar(saida);

    expect(linhas).toEqual([
      'URL: https://books.toscrape.com/catalogue/page-2.html',
      'Page 2 of 50',
      '1º livro: In Her Wake',
    ]);
  });
});
