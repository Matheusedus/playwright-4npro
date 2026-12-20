import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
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

  it.each(['SIGINT', 'SIGTERM'] as const)(
    'API-18 com o Chromium aberto, %s fecha tudo e sai com código 0 em até 10 s',
    async (sinal) => {
      const porta = await portaLivre();
      // TIMEOUT=1: o POST lança o Chromium e a navegação estoura em 1 ms (502),
      // sem depender de internet. O Chromium fica aberto, pronto para o próximo pedido.
      servidor = iniciarServidor({ PORT: String(porta), DB_PATH: join(pasta, 'teste.sqlite'), TIMEOUT: '1', SAIDA: 'db' });
      const url = await servidor.pronto;
      expect(url).not.toBeNull();
      const resposta = await fetch(`${url}/coletas/livros`, { method: 'POST' });
      expect(resposta.status).toBe(502);

      const filhos = descendentes(servidor.processo.pid!);
      expect(filhos.length).toBeGreaterThan(0);

      const inicio = Date.now();
      servidor.processo.kill(sinal);
      const fim = await servidor.fim;

      expect(fim.codigo).toBe(0);
      expect(Date.now() - inicio).toBeLessThan(10000);
      // Nenhum processo que o servidor abriu (Chromium e seus auxiliares) ficou vivo.
      await new Promise((r) => setTimeout(r, 300));
      expect(filhos.filter(vivo)).toEqual([]);
    },
  );
});

/** PIDs de todos os processos abaixo de `pid` (filhos, netos...), pela tabela do ps. */
function descendentes(pid: number): number[] {
  const linhas = execFileSync('ps', ['-eo', 'pid=,ppid=']).toString().trim().split('\n');
  const pares = linhas.map((linha) => linha.trim().split(/\s+/).map(Number));
  const achados: number[] = [];
  const fila = [pid];
  while (fila.length > 0) {
    const atual = fila.shift()!;
    for (const [filho, pai] of pares) {
      if (pai === atual) {
        achados.push(filho);
        fila.push(filho);
      }
    }
  }
  return achados;
}

function vivo(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

