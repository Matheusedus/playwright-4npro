import { Injectable } from '@nestjs/common';
import { PlaywrightService } from '../playwright/playwright.service';
import { abrir, Exemplo, primeiraLinha, Saida } from './exemplo';

const PAGINA_2 = 'https://books.toscrape.com/catalogue/page-2.html';

/**
 * `npm run cli -- exemplo clicar-paginar`
 *
 * Auto-wait: click() espera sozinho o elemento existir, estar visível e
 * habilitado antes de clicar. E waitForURL() espera a navegação terminar.
 * Nenhum sleep: o Playwright espera o necessário, até o TIMEOUT.
 */
@Injectable()
export class ClicarPaginarExemplo implements Exemplo {
  readonly nome = 'clicar-paginar';
  readonly conceito =
    'auto-wait: click() espera o elemento ficar clicável e waitForURL() espera a navegação, sem nenhum sleep.';

  constructor(private readonly playwright: PlaywrightService) {}

  async executar(saida: Saida): Promise<void> {
    const pagina = await this.playwright.novaPagina();
    try {
      await abrir(pagina, 'https://books.toscrape.com/');

      try {
        // O seletor 'li.next a' é o link "next" da paginação.
        await pagina.click('li.next a');
        // '**' casa com qualquer começo de URL: só o fim importa aqui.
        await pagina.waitForURL('**/catalogue/page-2.html');
      } catch (erro) {
        // Falha no clique ou na navegação (ex.: sem rede): diz qual página faltou.
        throw new Error(`Não foi possível abrir ${PAGINA_2}: ${primeiraLinha(erro)}`);
      }

      saida(`URL: ${pagina.url()}`);
      saida((await pagina.locator('li.current').textContent())?.trim() ?? '');
      const primeiro = await pagina.locator('article.product_pod h3 a').first().getAttribute('title');
      saida(`1º livro: ${primeiro}`);
    } finally {
      await pagina.context().close();
    }
  }
}
