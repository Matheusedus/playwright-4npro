import { TestingModule } from '@nestjs/testing';
import { capturarSaida, criarModuloExemplos } from '../../test/modulo-exemplos';
import { novoRegistro } from '../../test/rotas';
import { LoginExemplo } from './login.exemplo';

describe('exemplo login', () => {
  let modulo: TestingModule | undefined;

  afterEach(async () => {
    await modulo?.close();
    modulo = undefined;
  });

  it('EX-08 envia o formulário e, com o Logout na tela, imprime Login OK e a URL', async () => {
    modulo = await criarModuloExemplos();
    const { linhas, saida } = capturarSaida();

    await modulo.get(LoginExemplo).executar(saida);

    expect(linhas).toEqual(['Login OK', 'URL: https://quotes.toscrape.com/']);
  });

  it('EX-13 preenche o login com o usuário estudante e a senha 123456', async () => {
    const registro = novoRegistro();
    modulo = await criarModuloExemplos({ registro });

    await modulo.get(LoginExemplo).executar(() => undefined);

    // O que o navegador enviou de fato no POST, com os campos codificados.
    expect(registro.formulariosLogin).toHaveLength(1);
    const campos = new URLSearchParams(registro.formulariosLogin[0]);
    expect(campos.get('username')).toBe('estudante');
    expect(campos.get('password')).toBe('123456');
  });

  it('EX-09 sem o Logout até o TIMEOUT, falha com "Login falhou" e a mensagem da página', async () => {
    // TIMEOUT curto para o teste não esperar 30 s pelo Logout que não vem.
    modulo = await criarModuloExemplos({ rotas: { loginFalha: true }, ambiente: { TIMEOUT: 2000 } });

    // Erro lançado: o src/cli.ts imprime a mensagem e sai com código 1.
    await expect(modulo.get(LoginExemplo).executar(() => undefined)).rejects.toThrow(
      'Login falhou: Error while logging in: please, provide your username.',
    );
  });
});
