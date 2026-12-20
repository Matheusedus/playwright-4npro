import { TestingModule } from '@nestjs/testing';
import { capturarSaida, criarModuloExemplos } from '../../test/modulo-exemplos';
import { lerFixture } from '../../test/rotas';
import { ConteudoJsExemplo } from './conteudo-js.exemplo';

describe('exemplo conteudo-js', () => {
  let modulo: TestingModule | undefined;

  afterEach(async () => {
    await modulo?.close();
    modulo = undefined;
  });

  it('EX-10 mostra 0 citações no fetch(), 10 no Playwright e a 1ª citação com o autor', async () => {
    // O "fetch" do teste devolve o mesmo HTML que o site manda, sem rede.
    modulo = await criarModuloExemplos({ buscarHtml: async () => lerFixture('quotes-js.html') });
    const { linhas, saida } = capturarSaida();

    await modulo.get(ConteudoJsExemplo).executar(saida);

    expect(linhas).toEqual([
      'fetch(): 0 citações',
      'Playwright: 10 citações',
      '1ª citação: “The world as we have created it is a process of our thinking. It cannot be changed without changing our thinking.” - Albert Einstein',
    ]);
  });
});
