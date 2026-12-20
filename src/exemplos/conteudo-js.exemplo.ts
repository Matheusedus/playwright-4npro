import { Inject, Injectable } from '@nestjs/common';
import { PlaywrightService } from '../playwright/playwright.service';
import { BUSCAR_HTML, type BuscarHtml } from './buscar-html';
import { abrir, Exemplo, primeiraLinha, Saida } from './exemplo';

const URL_JS = 'https://quotes.toscrape.com/js/';

/**
 * `npm run cli -- exemplo conteudo-js`
 *
 * Nesta página as citações não estão no HTML: elas vêm num `var data = [...]`
 * dentro de um <script>, e é o JavaScript que monta os elementos .quote.
 * O fetch() só baixa o HTML (não executa JavaScript), então não acha nenhuma.
 * O Playwright usa um navegador de verdade, que executa o script.
 */
@Injectable()
export class ConteudoJsExemplo implements Exemplo {
  readonly nome = 'conteudo-js';
  readonly conceito =
    'fetch() só baixa o HTML; o Playwright executa o JavaScript da página, então vê o conteúdo montado por script.';

  constructor(
    private readonly playwright: PlaywrightService,
    // @Inject com o token: o tipo BuscarHtml é só uma função, sem classe para o Nest achar.
    @Inject(BUSCAR_HTML) private readonly buscarHtml: BuscarHtml,
  ) {}

  async executar(saida: Saida): Promise<void> {
    let html: string;
    try {
      html = await this.buscarHtml(URL_JS);
    } catch (erro) {
      throw new Error(`Não foi possível abrir ${URL_JS}: ${primeiraLinha(erro)}`);
    }
    // Conta no texto cru quantos elementos com class="quote" o HTML já traz.
    const noHtml = (html.match(/class="quote"/g) ?? []).length;
    saida(`fetch(): ${noHtml} citações`);

    const pagina = await this.playwright.novaPagina();
    try {
      await abrir(pagina, URL_JS);
      const citacoes = pagina.locator('.quote');
      // Espera o script montar a 1ª citação antes de contar.
      await citacoes.first().waitFor();
      saida(`Playwright: ${await citacoes.count()} citações`);

      const texto = await citacoes.first().locator('.text').textContent();
      const autor = await citacoes.first().locator('.author').textContent();
      saida(`1ª citação: ${texto} - ${autor}`);
    } finally {
      await pagina.context().close();
    }
  }
}
