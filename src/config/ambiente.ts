// Tipo da configuração já convertida: o resto da app nunca lida com as
// strings cruas do .env, só com booleanos e números de verdade.
export interface Ambiente {
  /** true = navegador sem janela; false = abre a janela para acompanhar. */
  HEADLESS: boolean;
  /** Atraso, em ms, que o Playwright aplica antes de cada ação. */
  SLOW_MO: number;
  /** Tempo máximo, em ms, de cada ação/espera da página. */
  TIMEOUT: number;
  /** Onde o comando coletar salva (usado na feature 3). */
  SAIDA: 'excel' | 'db' | 'ambos';
  /** Arquivo do SQLite (usado na feature 3). */
  DB_PATH: string;
}

// Padrões quando a variável não existe. HEADLESS=true e TIMEOUT=30000 são os
// mesmos padrões do próprio Playwright; SAIDA e DB_PATH deixam a feature 3
// funcionar sem .env.
const PADROES: Ambiente = {
  HEADLESS: true,
  SLOW_MO: 0,
  TIMEOUT: 30000,
  SAIDA: 'ambos',
  DB_PATH: 'data/coletas.sqlite',
};

// Lê uma variável como texto; ausente ou só espaços conta como "não definida".
function texto(env: Record<string, unknown>, nome: keyof Ambiente): string | undefined {
  const valor = env[nome];
  if (valor === undefined || valor === null) return undefined;
  // Do .env e do processo sempre chegam strings; JSON.stringify só cobre o caso
  // de alguém chamar a função com outro tipo, sem virar "[object Object]".
  const limpo = (typeof valor === 'string' ? valor : JSON.stringify(valor)).trim();
  return limpo === '' ? undefined : limpo;
}

/**
 * Converte as variáveis de ambiente na config tipada da app.
 *
 * É passada ao ConfigModule.forRoot({ validate }): o Nest chama esta função ao
 * iniciar, com o .env e as variáveis do processo juntos, e o que ela devolve é
 * o que o ConfigService entrega para o resto da app.
 */
export function validarAmbiente(env: Record<string, unknown>): Ambiente {
  const headless = texto(env, 'HEADLESS');
  const slowMo = texto(env, 'SLOW_MO');
  const timeout = texto(env, 'TIMEOUT');

  return {
    HEADLESS: headless === undefined ? PADROES.HEADLESS : headless === 'true',
    SLOW_MO: slowMo === undefined ? PADROES.SLOW_MO : Number(slowMo),
    TIMEOUT: timeout === undefined ? PADROES.TIMEOUT : Number(timeout),
    SAIDA: (texto(env, 'SAIDA') as Ambiente['SAIDA'] | undefined) ?? PADROES.SAIDA,
    DB_PATH: texto(env, 'DB_PATH') ?? PADROES.DB_PATH,
  };
}
