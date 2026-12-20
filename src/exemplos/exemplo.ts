import { Page } from 'playwright';

/** Para onde o exemplo escreve cada linha (no comando, console.log). */
export type Saida = (linha: string) => void;

/** Forma comum dos exemplos didáticos: cada um ensina um conceito. */
export interface Exemplo {
  readonly nome: string;
  /** Frase impressa no fim, como "Conceito: ...". */
  readonly conceito: string;
  executar(saida: Saida): Promise<void>;
}

/** Os nomes aceitos por `npm run cli -- exemplo <nome>`, na ordem sugerida. */
export const NOMES_EXEMPLOS = ['navegar', 'ler-textos', 'clicar-paginar', 'login', 'conteudo-js'] as const;

/**
 * page.goto com uma mensagem de erro legível.
 *
 * O erro do Playwright ("page.goto: net::ERR_INTERNET_DISCONNECTED at ...")
 * traz um log de várias linhas; aqui fica só o essencial e a URL que falhou.
 */
export async function abrir(pagina: Page, url: string): Promise<void> {
  try {
    await pagina.goto(url);
  } catch (erro) {
    throw new Error(`Não foi possível abrir ${url}: ${primeiraLinha(erro)}`);
  }
}

export function primeiraLinha(erro: unknown): string {
  const mensagem = erro instanceof Error ? erro.message : String(erro);
  return mensagem.split('\n')[0];
}
