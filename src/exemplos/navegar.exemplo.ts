import { mkdir } from 'node:fs/promises';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { chromium, Page } from 'playwright';
import { Ambiente } from '../config/ambiente';
import { abrir, Exemplo, Saida } from './exemplo';

const CAMINHO_PRINT = 'prints/navegar.png';

/**
 * `npm run cli -- exemplo navegar`
 *
 * Único exemplo que NÃO usa o PlaywrightService: aqui os três níveis do
 * Playwright aparecem um por um, que é justamente o que se quer mostrar.
 *   Browser → o processo do Chromium (caro de abrir).
 *   BrowserContext → uma "janela anônima": cookies e sessão próprios.
 *   Page → uma aba, onde se navega e se clica.
 */
@Injectable()
export class NavegarExemplo implements Exemplo {
  readonly nome = 'navegar';
  readonly conceito =
    'browser → context → page: o browser é o processo, o context isola a sessão e a page é a aba; HEADLESS=false mostra a janela.';

  constructor(private readonly config: ConfigService<Ambiente, true>) {}

  /**
   * @param aoCriarPagina usado só pelos testes, para interceptar as requisições
   * da página (page.route) antes de navegar. O comando nunca passa.
   */
  async executar(saida: Saida, aoCriarPagina?: (pagina: Page) => Promise<void>): Promise<void> {
    const headless = this.config.get('HEADLESS', { infer: true });
    const browser = await chromium.launch({ headless, slowMo: this.config.get('SLOW_MO', { infer: true }) });
    // Daqui em diante o navegador está aberto: o finally garante que ele fecha,
    // dê certo ou não. Um Chromium esquecido prenderia o processo.
    try {
      saida(`1. Browser aberto (${headless ? 'headless' : 'com janela'})`);

      const contexto = await browser.newContext();
      saida('2. Contexto criado');

      const pagina = await contexto.newPage();
      pagina.setDefaultTimeout(this.config.get('TIMEOUT', { infer: true }));
      saida('3. Página aberta');
      await aoCriarPagina?.(pagina);

      await abrir(pagina, 'https://books.toscrape.com/');
      saida(`Título: ${await pagina.title()}`);

      // recursive: cria prints/ se não existir e não reclama se já existir.
      await mkdir('prints', { recursive: true });
      // fullPage: a página inteira, não só o pedaço que cabe na janela.
      await pagina.screenshot({ path: CAMINHO_PRINT, fullPage: true });
      saida(`Print salvo em ${CAMINHO_PRINT}`);
    } finally {
      // Fechar o browser fecha junto todos os contextos e páginas dele.
      await browser.close();
    }
  }
}
