import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Page } from 'playwright';
import { PlaywrightService } from '../src/playwright/playwright.service';

// Cópias dos sites de treino, salvas em 2026-12-20. Os testes respondem com
// elas no lugar dos sites reais: o teste não depende da internet nem de o
// site continuar igual (quem confere o site real são os checks C1-C5).
const FIXTURES: Record<string, { arquivo: string; tipo: string }> = {
  'https://books.toscrape.com/': { arquivo: 'books-pagina-1.html', tipo: 'text/html; charset=utf-8' },
  'https://books.toscrape.com/catalogue/page-2.html': { arquivo: 'books-pagina-2.html', tipo: 'text/html; charset=utf-8' },
  'https://books.toscrape.com/catalogue/page-50.html': { arquivo: 'books-pagina-50.html', tipo: 'text/html; charset=utf-8' },
  'https://quotes.toscrape.com/login': { arquivo: 'quotes-login.html', tipo: 'text/html; charset=utf-8' },
  'https://quotes.toscrape.com/': { arquivo: 'quotes-logado.html', tipo: 'text/html; charset=utf-8' },
  'https://quotes.toscrape.com/js/': { arquivo: 'quotes-js.html', tipo: 'text/html; charset=utf-8' },
  'https://quotes.toscrape.com/static/jquery.js': { arquivo: 'quotes-jquery.js', tipo: 'application/javascript' },
};

export function lerFixture(arquivo: string): string {
  return readFileSync(join(__dirname, 'fixtures', arquivo), 'utf-8');
}

/** A página 1 dos livros com os 2 primeiros links sem href (para COL-22). */
export function paginaComDoisSemLink(): string {
  return lerFixture('books-pagina-1.html')
    .replace('<h3><a href="catalogue/a-light-in-the-attic_1000/index.html"', '<h3><a')
    .replace('<h3><a href="catalogue/tipping-the-velvet_999/index.html"', '<h3><a');
}

export interface OpcoesRotas {
  /** POST /login responde com a página de erro em vez de logar. */
  loginFalha?: boolean;
  /** Toda requisição falha como se não houvesse internet. */
  semRede?: boolean;
  /** Só estas URLs falham como se não houvesse internet (o resto responde normal). */
  semRedePara?: string[];
  /** A página de login abre, mas o envio (POST /login) falha como se a rede caísse. */
  semRedeNoEnvioDoLogin?: boolean;
  /** HTML que substitui a fixture destas URLs (ex.: uma página sem os itens). */
  corpos?: Record<string, string>;
  /** A 1ª página dos livros só responde quando esta promessa resolver (coleta "em andamento"). */
  segurar?: Promise<void>;
}

/** O que a página pediu e o que a rota respondeu, para o teste conferir. */
export interface RegistroRotas {
  /** Tudo o que a página pediu. */
  pedidas: string[];
  /** O que a rota respondeu localmente. */
  atendidas: string[];
  /** Respostas que não vieram da rota, ou seja, vieram da rede. Deve ficar vazio. */
  daRede: string[];
  /** Corpo de cada POST /login, como o navegador enviou (ex.: "username=...&password=..."). */
  formulariosLogin: string[];
  /** Cada página que recebeu as rotas, para o teste conferir se foi fechada. */
  paginas: Page[];
}

export function novoRegistro(): RegistroRotas {
  return { pedidas: [], atendidas: [], daRede: [], formulariosLogin: [], paginas: [] };
}

/**
 * Intercepta TODA requisição da página com page.route('**').
 *
 * page.route() é um recurso do Playwright: a requisição sai do navegador, mas
 * em vez de ir para a rede cai na nossa função, que decide a resposta
 * (route.fulfill), aborta (route.abort) ou deixa passar (route.continue).
 */
export async function instalarRotas(
  pagina: Page,
  opcoes: OpcoesRotas = {},
  registro: RegistroRotas = novoRegistro(),
): Promise<RegistroRotas> {
  registro.paginas.push(pagina);
  // O evento 'request' vê tudo o que a página pede, até o que escapasse da rota.
  pagina.on('request', (requisicao) => registro.pedidas.push(requisicao.url()));
  // Toda resposta que a página recebe e que não saiu da nossa rota veio da rede.
  // (Uma requisição bloqueada pelo próprio Chromium, como um script http:// numa
  // página https://, não tem resposta nenhuma e não aparece aqui.)
  pagina.on('response', (resposta) => {
    if (!registro.atendidas.includes(resposta.url())) registro.daRede.push(resposta.url());
  });

  await pagina.route('**', async (rota) => {
    const requisicao = rota.request();
    registro.atendidas.push(requisicao.url());

    if (opcoes.semRede || opcoes.semRedePara?.includes(requisicao.url())) {
      return rota.abort('internetdisconnected');
    }

    if (requisicao.url() === 'https://quotes.toscrape.com/login' && requisicao.method() === 'POST') {
      registro.formulariosLogin.push(requisicao.postData() ?? '');
      if (opcoes.semRedeNoEnvioDoLogin) return rota.abort('internetdisconnected');
      if (opcoes.loginFalha) {
        return rota.fulfill({ contentType: 'text/html; charset=utf-8', body: lerFixture('quotes-login-erro.html') });
      }
      // O site real responde 302 para "/". Um 302 simulado aqui faria o
      // Chromium seguir o redirecionamento direto pela rede, sem passar por
      // esta rota; o meta refresh é uma navegação nova, que a rota intercepta.
      return rota.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: '<meta http-equiv="refresh" content="0;url=https://quotes.toscrape.com/">',
      });
    }

    if (opcoes.segurar && requisicao.url() === 'https://books.toscrape.com/') await opcoes.segurar;

    const corpo = opcoes.corpos?.[requisicao.url()];
    if (corpo !== undefined) return rota.fulfill({ contentType: 'text/html; charset=utf-8', body: corpo });

    const fixture = FIXTURES[requisicao.url()];
    if (fixture) {
      return rota.fulfill({ contentType: fixture.tipo, body: lerFixture(fixture.arquivo) });
    }
    // CSS, imagens e o resto: 404 vazio. Nada sai para a internet.
    return rota.fulfill({ status: 404, body: '' });
  });

  return registro;
}

/**
 * Cria uma subclasse do PlaywrightService cujas páginas já vêm com as rotas.
 *
 * Usada com overrideProvider(PlaywrightService).useClass(...). Por ser
 * subclasse, herda o onModuleDestroy real: modulo.close() fecha o Chromium do
 * teste. Também herda o construtor, e com ele os metadados que o Nest usa para
 * injetar o ConfigService.
 */
export function servicoComRotas(opcoes: OpcoesRotas = {}, registro?: RegistroRotas): typeof PlaywrightService {
  return class PlaywrightServiceComRotas extends PlaywrightService {
    override async novaPagina(): Promise<Page> {
      const pagina = await super.novaPagina();
      await instalarRotas(pagina, opcoes, registro);
      return pagina;
    }
  };
}
