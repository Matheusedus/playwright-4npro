import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { ConfigService } from '@nestjs/config';
import { TestingModule } from '@nestjs/testing';
import { Browser } from 'playwright';
import { capturarSaida, criarModuloExemplos } from '../../test/modulo-exemplos';
import { instalarRotas, lerFixture, novoRegistro, OpcoesRotas, RegistroRotas } from '../../test/rotas';
import { BuscarHtml, buscarHtmlProvider } from './buscar-html';
import { ClicarPaginarExemplo } from './clicar-paginar.exemplo';
import { ConteudoJsExemplo } from './conteudo-js.exemplo';
import { Exemplo } from './exemplo';
import { LerTextosExemplo } from './ler-textos.exemplo';
import { LoginExemplo } from './login.exemplo';
import { NavegarExemplo } from './navegar.exemplo';

// Os 4 exemplos que usam o PlaywrightService, com a URL que cada um abre primeiro.
const COM_SERVICE: [string, new (...args: never[]) => Exemplo, string][] = [
  ['ler-textos', LerTextosExemplo, 'https://books.toscrape.com/'],
  ['clicar-paginar', ClicarPaginarExemplo, 'https://books.toscrape.com/'],
  ['login', LoginExemplo, 'https://quotes.toscrape.com/login'],
  ['conteudo-js', ConteudoJsExemplo, 'https://quotes.toscrape.com/js/'],
];

describe('exemplos sem rede', () => {
  let modulo: TestingModule | undefined;

  afterEach(async () => {
    await modulo?.close();
    modulo = undefined;
  });

  // fetch do conteudo-js sem rede: o mesmo TypeError que o fetch do Node lança.
  const fetchSemRede: BuscarHtml = () => Promise.reject(new TypeError('fetch failed'));
  const fetchOk: BuscarHtml = async () => lerFixture('quotes-js.html');

  async function montar(rotas: OpcoesRotas, registro: RegistroRotas, buscarHtml = fetchSemRede) {
    modulo = await criarModuloExemplos({ rotas, registro, buscarHtml, ambiente: { TIMEOUT: 3000 } });
    return modulo;
  }

  it.each(COM_SERVICE)('EX-11 %s sem rede falha com a URL que não abriu', async (_nome, Classe, url) => {
    const m = await montar({ semRede: true }, novoRegistro());

    await expect(m.get(Classe).executar(() => undefined)).rejects.toThrow(`Não foi possível abrir ${url}: `);
  });

  it('EX-11 clicar-paginar sem rede só na página 2 falha com a URL da página 2', async () => {
    const m = await montar({ semRedePara: ['https://books.toscrape.com/catalogue/page-2.html'] }, novoRegistro());

    await expect(m.get(ClicarPaginarExemplo).executar(() => undefined)).rejects.toThrow(
      'Não foi possível abrir https://books.toscrape.com/catalogue/page-2.html: ',
    );
  });

  it('EX-11 login sem rede no envio falha com a URL do envio, não com "Login falhou"', async () => {
    const m = await montar({ semRedeNoEnvioDoLogin: true }, novoRegistro());

    await expect(m.get(LoginExemplo).executar(() => undefined)).rejects.toThrow(
      'Não foi possível abrir https://quotes.toscrape.com/login: ',
    );
  });

  it.each(COM_SERVICE)('EX-12 %s fecha a página que abriu quando falha', async (_nome, Classe) => {
    const registro = novoRegistro();
    const m = await montar({ semRede: true }, registro, fetchOk);

    await m.get(Classe).executar(() => undefined).catch(() => undefined);

    expect(registro.paginas.length).toBeGreaterThan(0);
    expect(registro.paginas.every((p) => p.isClosed())).toBe(true);
  });

  it.each(COM_SERVICE)('EX-12 %s fecha a página que abriu quando dá certo', async (_nome, Classe) => {
    const registro = novoRegistro();
    const m = await montar({}, registro, fetchOk);

    await m.get(Classe).executar(() => undefined);

    expect(registro.paginas.every((p) => p.isClosed())).toBe(true);
  });

  it('EX-11 navegar sem rede falha com a URL e EX-12 fecha o próprio navegador', async () => {
    const m = await montar({}, novoRegistro());
    let navegador: Browser | null = null;

    await expect(
      m.get(NavegarExemplo).executar(capturarSaida().saida, async (pagina) => {
        navegador = pagina.context().browser();
        await instalarRotas(pagina, { semRede: true });
      }),
    ).rejects.toThrow('Não foi possível abrir https://books.toscrape.com/: ');

    expect(navegador).not.toBeNull();
    expect(navegador!.isConnected()).toBe(false);
  });
});

describe('BUSCAR_HTML (fetch do conteudo-js)', () => {
  let servidor: Server;
  let base: string;

  // Servidor HTTP local, sem internet: /500 responde erro e /lento nunca responde.
  beforeAll(async () => {
    servidor = createServer((req, res) => {
      if (req.url === '/500') {
        res.statusCode = 500;
        res.end('<p>erro</p>');
      }
      // /lento: não responde; o fetch tem de desistir sozinho.
    });
    await new Promise<void>((resolve) => servidor.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    servidor.closeAllConnections();
    await new Promise((resolve) => servidor.close(resolve));
  });

  function buscarHtml(timeout: number): BuscarHtml {
    const config = { get: () => timeout } as unknown as ConfigService;
    return (buscarHtmlProvider as { useFactory: (c: ConfigService) => BuscarHtml }).useFactory(config);
  }

  it('EX-11 trata resposta HTTP de erro como falha, não como "0 citações"', async () => {
    await expect(buscarHtml(3000)(`${base}/500`)).rejects.toThrow('HTTP 500');
  });

  it('EX-11 desiste depois do TIMEOUT quando o site não responde', async () => {
    const inicio = Date.now();
    await expect(buscarHtml(500)(`${base}/lento`)).rejects.toThrow();
    expect(Date.now() - inicio).toBeLessThan(3000);
  });
});
