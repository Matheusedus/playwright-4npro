import { ConfigModule, ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { Ambiente, validarAmbiente } from './ambiente';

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
      PORT: 3000,
    });
  });

  it('BASE-02 converte os valores definidos, com HEADLESS booleano e SLOW_MO/TIMEOUT numéricos', () => {
    // toStrictEqual compara também o tipo: false (boolean) ≠ "false" (string).
    expect(
      validarAmbiente({
        HEADLESS: 'false',
        SLOW_MO: '250',
        TIMEOUT: '10000',
        SAIDA: 'excel',
        DB_PATH: 'tmp/x.sqlite',
        PORT: '8080',
      }),
    ).toStrictEqual({
      HEADLESS: false,
      SLOW_MO: 250,
      TIMEOUT: 10000,
      SAIDA: 'excel',
      DB_PATH: 'tmp/x.sqlite',
      PORT: 8080,
    });
  });

  // Cada linha: variável, valor inválido. it.each gera um teste por linha, e o
  // nome de cada um mostra o caso (ex.: "HEADLESS=talvez").
  it.each([
    ['HEADLESS', 'talvez'],
    ['HEADLESS', 'TRUE'],
    ['HEADLESS', '1'],
    ['SLOW_MO', '-5'],
    ['SLOW_MO', '1.5'],
    ['SLOW_MO', 'abc'],
    ['TIMEOUT', '0'],
    ['TIMEOUT', '-1'],
    ['TIMEOUT', '10s'],
    ['SAIDA', 'csv'],
  ])('BASE-03 recusa %s=%s com mensagem que cita a variável e o valor', (nome, valor) => {
    expect(() => validarAmbiente({ [nome]: valor })).toThrow(`${nome}: valor inválido "${valor}"`);
  });

  it('BASE-03 lista todas as variáveis inválidas na mesma mensagem', () => {
    // Quem corrige o .env vê todos os erros de uma vez, não um por execução.
    expect(() => validarAmbiente({ HEADLESS: 'sim', TIMEOUT: 'nunca' })).toThrow(
      /HEADLESS: valor inválido "sim"[\s\S]*TIMEOUT: valor inválido "nunca"/,
    );
  });
});

describe('ConfigModule com validarAmbiente', () => {
  const nomes = ['HEADLESS', 'SLOW_MO', 'TIMEOUT', 'SAIDA', 'DB_PATH'] as const;
  const original: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const nome of nomes) original[nome] = process.env[nome];
  });

  // Devolve o process.env como estava: os testes não podem vazar variáveis.
  afterEach(() => {
    for (const nome of nomes) {
      if (original[nome] === undefined) delete process.env[nome];
      else process.env[nome] = original[nome];
    }
  });

  it('BASE-02 entrega pelo ConfigService os valores definidos no ambiente, já tipados', async () => {
    Object.assign(process.env, {
      HEADLESS: 'false',
      SLOW_MO: '250',
      TIMEOUT: '10000',
      SAIDA: 'excel',
      DB_PATH: 'tmp/x.sqlite',
    });
    const modulo = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ ignoreEnvFile: true, validate: validarAmbiente })],
    }).compile();
    const config = modulo.get<ConfigService<Ambiente, true>>(ConfigService);

    expect(config.get('HEADLESS', { infer: true })).toBe(false);
    expect(config.get('SLOW_MO', { infer: true })).toBe(250);
    expect(config.get('TIMEOUT', { infer: true })).toBe(10000);
    expect(config.get('SAIDA', { infer: true })).toBe('excel');
    expect(config.get('DB_PATH', { infer: true })).toBe('tmp/x.sqlite');
    await modulo.close();
  });
});
