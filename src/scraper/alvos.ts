import { Alvo } from './alvo';

// A nota vem como classe CSS: <p class="star-rating Three">.
const NOTAS: Record<string, number> = { One: 1, Two: 2, Three: 3, Four: 4, Five: 5 };

/**
 * books.toscrape.com: loja de treino com 1000 livros em 50 páginas de 20.
 */
const livros: Alvo = {
  nome: 'livros',
  url: 'https://books.toscrape.com/',
  seletorItens: 'article.product_pod',
  seletorProxima: 'li.next a',
  maxPaginas: 50,
  campoChave: 'link',
  campos: [
    // O texto do link vem cortado ("A Light in the ..."); o title tem o nome inteiro.
    { nome: 'titulo', seletor: 'h3 a', tipo: 'atributo', atributo: 'title' },
    {
      nome: 'preco',
      seletor: '.price_color',
      tipo: 'texto',
      // "£51.77" → 51.77: número ordena e soma no Excel e no banco.
      transformar: (valor) => Number(valor.replace(/[^\d.]/g, '')),
    },
    {
      nome: 'disponibilidade',
      seletor: '.availability',
      tipo: 'texto',
      // O texto vem cercado de espaços e quebras de linha no HTML.
      transformar: (valor) => valor.trim(),
    },
    {
      nome: 'nota',
      seletor: 'p.star-rating',
      tipo: 'atributo',
      atributo: 'class',
      // "star-rating Three" → 3; palavra desconhecida → null.
      transformar: (valor) => NOTAS[valor.replace('star-rating', '').trim()] ?? null,
    },
    {
      nome: 'link',
      seletor: 'h3 a',
      tipo: 'atributo',
      atributo: 'href',
      // O href é relativo à página: "catalogue/..." na 1ª, "in-her-wake_980/..."
      // da 2ª em diante. new URL(href, urlDaPagina) resolve como o navegador.
      // href vazio fica vazio: senão viraria a URL da página e colidiria no hash.
      transformar: (valor, { urlPagina }) => (valor === '' ? '' : new URL(valor, urlPagina).href),
    },
  ],
};

/** Alvos disponíveis em `npm run cli -- coletar <alvo>`. */
export const ALVOS: Record<string, Alvo> = { livros };
