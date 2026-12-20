import { execFile } from 'node:child_process';
import { join } from 'node:path';

export interface ResultadoCli {
  codigo: number;
  stdout: string;
  stderr: string;
  /** true quando o processo não terminou sozinho e foi morto pelo timeout. */
  encerradoPorTimeout: boolean;
}

const RAIZ = join(__dirname, '..');
const TS_NODE = join(RAIZ, 'node_modules', '.bin', 'ts-node');

// As variáveis que a app lê. Elas são removidas do ambiente herdado para que
// cada teste diga explicitamente o que a CLI vai receber.
const VARIAVEIS_DA_APP = ['HEADLESS', 'SLOW_MO', 'TIMEOUT', 'SAIDA', 'DB_PATH', 'PORT'];

// Roda a CLI de verdade, num processo separado, como `npm run cli -- <args>`.
// Um processo próprio é a única forma de conferir o código de saída e de provar
// que nenhum Chromium ficou aberto: um navegador vivo prenderia o processo e o
// teste estouraria o timeout.
export function rodarCli(args: string[], env: Record<string, string> = {}): Promise<ResultadoCli> {
  const herdado = { ...process.env };
  for (const nome of VARIAVEIS_DA_APP) delete herdado[nome];

  return new Promise((resolve) => {
    execFile(
      TS_NODE,
      [join(RAIZ, 'src', 'cli.ts'), ...args],
      { cwd: RAIZ, env: { ...herdado, ...env }, timeout: 45000 },
      (erro, stdout, stderr) => {
        const codigo = erro ? (typeof erro.code === 'number' ? erro.code : -1) : 0;
        resolve({ codigo, stdout, stderr, encerradoPorTimeout: erro?.killed === true });
      },
    );
  });
}
