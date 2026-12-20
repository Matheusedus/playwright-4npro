import { Locator, Page } from 'playwright';
import { Alvo, Campo } from './alvo';

/**
 * Lê os campos de cada item da página atual.
 *
 * É uma função separada do ScraperService para poder ser testada com
 * page.setContent(), que carrega um HTML direto na página, sem rede. Como a
 * página fica em "about:blank", a URL usada para resolver links relativos é
 * passada em urlPagina.
 */
export async function extrairItens(
  pagina: Page,
  alvo: Alvo,
  urlPagina: string = pagina.url(),
): Promise<Record<string, unknown>[]> {
  const itens = pagina.locator(alvo.seletorItens);
  const total = await itens.count();

  const resultado: Record<string, unknown>[] = [];
  for (let i = 0; i < total; i++) {
    const item = itens.nth(i);
    const dados: Record<string, unknown> = {};
    for (const campo of alvo.campos) {
      const valor = await lerCampo(item, campo);
      dados[campo.nome] = campo.transformar ? campo.transformar(valor, { urlPagina }) : valor;
    }
    resultado.push(dados);
  }
  return resultado;
}

async function lerCampo(item: Locator, campo: Campo): Promise<string> {
  const elemento = campo.seletor ? item.locator(campo.seletor).first() : item;
  // textContent()/getAttribute() esperam o elemento aparecer, até o TIMEOUT.
  // Os itens já estão na página; se o campo não existe neste item (um livro
  // sem nota, por exemplo), count() responde na hora e o valor fica vazio.
  if ((await elemento.count()) === 0) return '';
  const valor = campo.tipo === 'texto' ? await elemento.textContent() : await elemento.getAttribute(campo.atributo ?? '');
  return valor ?? '';
}
