import { Injectable } from '@nestjs/common';
import { PlaywrightService } from '../playwright/playwright.service';
import { abrir, Exemplo, Saida } from './exemplo';

/**
 * `npm run cli -- exemplo ler-textos`
 *
 * Lê vários elementos de uma vez com um locator. Um locator é uma "receita"
 * para achar elementos (aqui, um seletor CSS): ele não busca nada ao ser
 * criado, só quando um método como allTextContents() é chamado.
 */
@Injectable()
export class LerTextosExemplo implements Exemplo {
  readonly nome = 'ler-textos';
  readonly conceito =
    'locator() acha vários elementos; allTextContents() lê o texto visível e getAttribute() lê um atributo, que pode ter mais informação que o texto.';

  constructor(private readonly playwright: PlaywrightService) {}

  async executar(saida: Saida): Promise<void> {
    const pagina = await this.playwright.novaPagina();
    try {
      await abrir(pagina, 'https://books.toscrape.com/');

      const links = pagina.locator('article.product_pod h3 a');
      // O texto do link vem cortado pelo próprio site ("A Light in the ...").
      const textos = await links.allTextContents();
      // O atributo title do mesmo link guarda o título inteiro.
      const titulos: string[] = [];
      for (let i = 0; i < textos.length; i++) {
        titulos.push((await links.nth(i).getAttribute('title')) ?? '');
      }
      const precos = await pagina.locator('article.product_pod .price_color').allTextContents();

      saida(`${textos.length} livros na página 1 (texto do link | atributo title | preço):`);
      textos.forEach((texto, i) => saida(`${i + 1}. ${texto} | ${titulos[i]} | ${precos[i]}`));
    } finally {
      // Contrato do PlaywrightService: quem pede a página fecha o contexto.
      await pagina.context().close();
    }
  }
}
