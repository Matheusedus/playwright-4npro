import { Page } from 'playwright';

/**
 * Um campo a extrair de cada item da lista.
 *
 * Exemplo: o preço de um livro é o texto do elemento `.price_color` dentro do
 * item; o título é o atributo `title` do link `h3 a`.
 */
export interface Campo {
  /** Nome em snake_case (AD-002): vira a chave em `dados` e o cabeçalho do Excel. */
  nome: string;
  /** Seletor CSS relativo ao item; ausente = o próprio elemento do item. */
  seletor?: string;
  /** 'texto' lê textContent; 'atributo' lê getAttribute(atributo). */
  tipo: 'texto' | 'atributo';
  atributo?: string;
  /**
   * Converte o valor lido (sempre string; '' quando não há elemento ou valor).
   * urlPagina permite montar links absolutos a partir de hrefs relativos.
   */
  transformar?: (valor: string, contexto: { urlPagina: string }) => unknown;
}

/**
 * Descrição de um site a coletar. O ScraperService é genérico: para coletar um
 * site novo, basta descrevê-lo com um Alvo em alvos.ts.
 */
export interface Alvo {
  nome: string;
  /** Primeira página da lista. */
  url: string;
  /** Seletor de cada item da lista (um livro, uma citação...). */
  seletorItens: string;
  campos: Campo[];
  /** Campo cujo valor identifica o item; o hash do banco vem dele. */
  campoChave: string;
  /** Link para a próxima página; ausente = o site tem uma página só. */
  seletorProxima?: string;
  /** Limite de páginas aceito em --paginas. */
  maxPaginas: number;
  /** Roda com a página antes de abrir a url (ex.: fazer login). */
  antes?: (pagina: Page) => Promise<void>;
}
