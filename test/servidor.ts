import { ChildProcess, spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { join } from 'node:path';

const RAIZ = join(__dirname, '..');
const TS_NODE = join(RAIZ, 'node_modules', '.bin', 'ts-node');
const VARIAVEIS_DA_APP = ['HEADLESS', 'SLOW_MO', 'TIMEOUT', 'SAIDA', 'DB_PATH', 'PORT'];

export interface FimDoServidor {
  codigo: number | null;
  sinal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
}

export interface Servidor {
  processo: ChildProcess;
  /** A URL quando o servidor imprimiu "API em"; null se ele terminou antes. */
  pronto: Promise<string | null>;
  /** Resolve quando o processo termina. */
  fim: Promise<FimDoServidor>;
}

/** Uma porta TCP livre agora: abre um servidor na porta 0, lê qual veio e fecha. */
export function portaLivre(): Promise<number> {
  return new Promise((resolve, reject) => {
    const servidor = createServer();
    servidor.once('error', reject);
    servidor.listen(0, '127.0.0.1', () => {
      const endereco = servidor.address();
      const porta = typeof endereco === 'object' && endereco ? endereco.port : 0;
      servidor.close(() => resolve(porta));
    });
  });
}

/**
 * Sobe `ts-node src/main.ts` num processo separado, como `npm run start`.
 * Processo próprio porque é o único jeito de provar o código de saída e o
 * que acontece com um sinal (SIGINT/SIGTERM) de verdade.
 */
export function iniciarServidor(env: Record<string, string>): Servidor {
  const herdado = { ...process.env };
  for (const nome of VARIAVEIS_DA_APP) delete herdado[nome];

  const processo = spawn(TS_NODE, [join(RAIZ, 'src', 'main.ts')], { cwd: RAIZ, env: { ...herdado, ...env } });
  let stdout = '';
  let stderr = '';
  processo.stderr.on('data', (parte: Buffer) => (stderr += parte.toString()));

  const pronto = new Promise<string | null>((resolve) => {
    // Sem resposta em 20 s, mata o processo: o teste falha em vez de travar.
    const limite = setTimeout(() => processo.kill('SIGKILL'), 20000);
    processo.stdout.on('data', (parte: Buffer) => {
      stdout += parte.toString();
      const achado = /API em (http:\/\/localhost:\d+)/.exec(stdout);
      if (achado) {
        clearTimeout(limite);
        resolve(achado[1]);
      }
    });
    processo.once('exit', () => {
      clearTimeout(limite);
      resolve(null);
    });
  });

  const fim = new Promise<FimDoServidor>((resolve) => {
    processo.once('exit', (codigo, sinal) => resolve({ codigo, sinal, stdout, stderr }));
  });

  return { processo, pronto, fim };
}
