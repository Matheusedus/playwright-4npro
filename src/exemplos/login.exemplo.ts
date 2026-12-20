import { Injectable } from '@nestjs/common';
import { Request } from 'playwright';
import { PlaywrightService } from '../playwright/playwright.service';
import { abrir, Exemplo, Saida } from './exemplo';

/**
 * `npm run cli -- exemplo login`
 *
 * Preenche e envia um formulário, e confere o resultado pelo que aparece na
 * tela (o link Logout), não pela URL: é o que um usuário veria.
 * O site de treino aceita qualquer usuário e senha não vazios.
 */
@Injectable()
export class LoginExemplo implements Exemplo {
  readonly nome = 'login';
  readonly conceito =
    'fill() digita nos campos, click() envia o formulário e esperar um elemento (o Logout) confirma o resultado na tela.';

  constructor(private readonly playwright: PlaywrightService) {}

  async executar(saida: Saida): Promise<void> {
    const pagina = await this.playwright.novaPagina();
    try {
      await abrir(pagina, 'https://quotes.toscrape.com/login');

      // fill() limpa o campo e digita o valor (localizado pelo id do input).
      await pagina.fill('#username', 'estudante');
      await pagina.fill('#password', '123456');

      // Guarda a 1ª navegação que falhar depois do envio (ex.: sem rede), para
      // não confundir "a rede caiu" com "o site recusou o login".
      let navegacaoQueFalhou: Request | undefined;
      pagina.on('requestfailed', (requisicao) => {
        if (requisicao.isNavigationRequest() && !navegacaoQueFalhou) navegacaoQueFalhou = requisicao;
      });

      await pagina.click('input[type=submit]');

      try {
        // getByRole procura como uma pessoa procuraria: um link chamado "Logout".
        await pagina.getByRole('link', { name: 'Logout' }).waitFor();
      } catch {
        if (navegacaoQueFalhou) {
          throw new Error(
            `Não foi possível abrir ${navegacaoQueFalhou.url()}: ${navegacaoQueFalhou.failure()?.errorText ?? 'falha de rede'}`,
          );
        }
        // O site mostra o motivo num <p class="error">; pode não existir.
        const motivo = await pagina
          .locator('p.error')
          .textContent({ timeout: 1000 })
          .catch(() => null);
        throw new Error(`Login falhou: ${motivo?.trim() || 'sem mensagem na página'}`);
      }

      saida('Login OK');
      saida(`URL: ${pagina.url()}`);
    } finally {
      await pagina.context().close();
    }
  }
}
