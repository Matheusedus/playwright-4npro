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
  /** Porta do servidor HTTP (npm run start, feature 4). */
  PORT: number;
  /**
   * Ambiente de execução; "production" desliga o synchronize do banco.
   * Repassado sem validação e só quando definido. Com o validate do
   * @nestjs/config, só as chaves devolvidas aqui chegam ao ConfigService: sem
   * isto, um NODE_ENV escrito no .env nunca seria visto.
   */
  NODE_ENV?: string;
  /**
   * Interno, nunca lido do .env: true só no servidor HTTP (ApiModule). Diz ao
   * PlaywrightService que quem trata Ctrl+C/SIGTERM é o Nest, e não o Playwright.
   */
  SINAIS_PELO_NEST?: boolean;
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
  PORT: 3000,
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

// Uma regra por variável: recebe o texto e devolve o valor convertido, ou
// undefined quando o texto não serve. "esperado" vai para a mensagem de erro.
interface Regra<T> {
  esperado: string;
  converter: (texto: string) => T | undefined;
}

const SO_DIGITOS = /^\d+$/;

const REGRAS: { [K in Exclude<keyof Ambiente, 'NODE_ENV' | 'SINAIS_PELO_NEST'>]: Regra<Ambiente[K]> } = {
  HEADLESS: {
    esperado: 'true ou false',
    converter: (t) => (t === 'true' ? true : t === 'false' ? false : undefined),
  },
  SLOW_MO: {
    esperado: 'inteiro >= 0, em ms',
    converter: (t) => (SO_DIGITOS.test(t) ? Number(t) : undefined),
  },
  TIMEOUT: {
    esperado: 'inteiro > 0, em ms',
    converter: (t) => (SO_DIGITOS.test(t) && Number(t) > 0 ? Number(t) : undefined),
  },
  SAIDA: {
    esperado: 'excel, db ou ambos',
    converter: (t) => (t === 'excel' || t === 'db' || t === 'ambos' ? t : undefined),
  },
  DB_PATH: {
    esperado: 'caminho de arquivo',
    converter: (t) => t,
  },
  PORT: {
    esperado: 'inteiro de 1 a 65535',
    // Porta 0 seria "qualquer porta livre": o servidor subiria num endereço
    // que ninguém sabe qual é. Acima de 65535 não existe porta TCP.
    converter: (t) => (SO_DIGITOS.test(t) && Number(t) >= 1 && Number(t) <= 65535 ? Number(t) : undefined),
  },
};

/**
 * Converte e valida as variáveis de ambiente na config tipada da app.
 *
 * É passada ao ConfigModule.forRoot({ validate }): o Nest chama esta função ao
 * iniciar, com o .env e as variáveis do processo juntos, e o que ela devolve é
 * o que o ConfigService entrega para o resto da app.
 *
 * Fail fast: variável ausente usa o padrão, mas variável presente e com valor
 * errado derruba a inicialização. Trocar um erro de digitação por um padrão em
 * silêncio esconderia o problema (ex.: HEADLESS=fasle rodaria sem janela).
 */
export function validarAmbiente(env: Record<string, unknown>): Ambiente {
  const resultado: Partial<Record<keyof Ambiente, unknown>> = {};
  const erros: string[] = [];

  const nodeEnv = texto(env, 'NODE_ENV');
  if (nodeEnv !== undefined) resultado.NODE_ENV = nodeEnv;

  for (const nome of Object.keys(REGRAS) as (keyof typeof REGRAS)[]) {
    const valor = texto(env, nome);
    if (valor === undefined) {
      resultado[nome] = PADROES[nome];
      continue;
    }
    const regra = REGRAS[nome] as Regra<unknown>;
    const convertido = regra.converter(valor);
    if (convertido === undefined) {
      erros.push(`${nome}: valor inválido "${valor}" (esperado: ${regra.esperado})`);
    } else {
      resultado[nome] = convertido;
    }
  }

  // Junta todos os erros numa mensagem só: quem corrige o .env vê tudo de uma vez.
  if (erros.length > 0) {
    throw new Error(`Configuração inválida no .env:\n  ${erros.join('\n  ')}`);
  }
  return resultado as Ambiente;
}
