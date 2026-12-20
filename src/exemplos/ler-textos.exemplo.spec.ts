import { TestingModule } from '@nestjs/testing';
import { capturarSaida, criarModuloExemplos } from '../../test/modulo-exemplos';
import { novoRegistro } from '../../test/rotas';
import { LerTextosExemplo } from './ler-textos.exemplo';

describe('exemplo ler-textos', () => {
  let modulo: TestingModule | undefined;

  afterEach(async () => {
    await modulo?.close();
    modulo = undefined;
  });

  it('EX-06 imprime os 20 livros com o texto do link, o title completo e o preço', async () => {
    modulo = await criarModuloExemplos();
    const { linhas, saida } = capturarSaida();

    await modulo.get(LerTextosExemplo).executar(saida);

    const livros = linhas.filter((linha) => /^\d+\. /.test(linha));
    expect(livros).toHaveLength(20);
    // O 1º livro mostra a lição do exemplo: texto cortado × atributo completo.
    expect(livros[0]).toBe('1. A Light in the ... | A Light in the Attic | £51.77');
    expect(livros[19]).toBe("20. It's Only the Himalayas | It's Only the Himalayas | £45.17");
  });

  it('EX-14 responde a toda requisição com as fixtures, sem nada sair para a rede', async () => {
    const registro = novoRegistro();
    modulo = await criarModuloExemplos({}, registro);

    await modulo.get(LerTextosExemplo).executar(() => undefined);

    // Toda requisição aos sites de treino passou pela rota...
    const aosSites = registro.pedidas.filter((url) => /^https:\/\/(books|quotes)\.toscrape\.com\//.test(url));
    expect(aosSites.length).toBeGreaterThan(0);
    expect(aosSites.filter((url) => !registro.atendidas.includes(url))).toEqual([]);
    // ...e nenhuma resposta, de site nenhum, veio da rede.
    expect(registro.daRede).toEqual([]);
  });
});
