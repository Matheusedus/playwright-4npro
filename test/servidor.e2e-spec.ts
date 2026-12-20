import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { iniciarServidor, portaLivre, Servidor } from './servidor';

describe('npm run start', () => {
  let servidor: Servidor | undefined;
  let pasta: string;

  beforeEach(() => {
    pasta = mkdtempSync(join(tmpdir(), 'servidor-'));
  });

  afterEach(async () => {
    if (servidor && servidor.processo.exitCode === null && servidor.processo.signalCode === null) {
      servidor.processo.kill('SIGKILL');
      await servidor.fim;
    }
    servidor = undefined;
    rmSync(pasta, { recursive: true, force: true });
  });

  it('API-01 atende em 127.0.0.1 na porta PORT e imprime o endereço', async () => {
    const porta = await portaLivre();
    servidor = iniciarServidor({ PORT: String(porta), DB_PATH: join(pasta, 'teste.sqlite') });

    expect(await servidor.pronto).toBe(`http://localhost:${porta}`);
    const resposta = await fetch(`http://127.0.0.1:${porta}/itens?alvo=livros`);
    expect(resposta.status).toBe(200);
  });

  it.each(['abc', '0', '65536', '80.5'])('API-02 recusa PORT=%s na inicialização e sai com código 1', async (valor) => {
    servidor = iniciarServidor({ PORT: valor, DB_PATH: join(pasta, 'teste.sqlite') });

    expect(await servidor.pronto).toBeNull();
    const fim = await servidor.fim;
    expect(fim.codigo).toBe(1);
    expect(fim.stderr).toContain(`PORT: valor inválido "${valor}" (esperado: inteiro de 1 a 65535)`);
  });
});
