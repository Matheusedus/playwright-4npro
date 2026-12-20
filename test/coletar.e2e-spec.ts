import { rodarCli } from './cli';

describe('npm run cli -- coletar', () => {
  it('COL-06 com --paginas fora do limite sai com código 1 e a mensagem do limite', async () => {
    const resultado = await rodarCli(['coletar', 'livros', '--paginas=51']);

    expect(resultado.codigo).toBe(1);
    expect(resultado.stderr).toContain('--paginas inválido: "51" (use um inteiro de 1 a 50)');
  });
});
