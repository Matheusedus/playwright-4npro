import { validarAmbiente } from './ambiente';

// validarAmbiente é uma função pura: recebe um objeto de variáveis e devolve a
// config tipada. Por isso dá para testá-la sem subir o Nest e sem depender do
// .env da máquina: o teste passa exatamente o "ambiente" que quer simular.
describe('validarAmbiente', () => {
  it('BASE-01 usa os padrões quando nenhuma variável está definida', () => {
    expect(validarAmbiente({})).toEqual({
      HEADLESS: true,
      SLOW_MO: 0,
      TIMEOUT: 30000,
      SAIDA: 'ambos',
      DB_PATH: 'data/coletas.sqlite',
    });
  });
});
