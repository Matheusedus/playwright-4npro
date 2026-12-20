import { rodarCli } from './cli';

describe('npm run cli -- coletar', () => {
  it('COL-06 com --paginas fora do limite sai com código 1 e a mensagem do limite', async () => {
    const resultado = await rodarCli(['coletar', 'livros', '--paginas=51']);

    expect(resultado.codigo).toBe(1);
    expect(resultado.stderr).toContain('--paginas inválido: "51" (use um inteiro de 1 a 50)');
  });

  it('COL-07 com um alvo desconhecido sai com código 1 e lista os alvos', async () => {
    const resultado = await rodarCli(['coletar', 'filmes']);

    expect(resultado.codigo).toBe(1);
    expect(resultado.stderr).toContain('Alvo desconhecido: "filmes". Alvos disponíveis: livros');
  });

  it('COL-15 com --saida inválida sai com código 1 e os valores aceitos', async () => {
    const resultado = await rodarCli(['coletar', 'livros', '--saida=csv']);

    expect(resultado.codigo).toBe(1);
    expect(resultado.stderr).toContain('--saida inválida: "csv" (use excel, db ou ambos)');
  });
});

