import { TestingModule } from '@nestjs/testing';
import { criarModuloColeta } from '../../test/modulo-coleta';
import { novoRegistro, paginaComDoisSemLink } from '../../test/rotas';
import { abrir } from '../exemplos/exemplo';
import { Alvo } from './alvo';
import { ALVOS } from './alvos';
import { ScraperService } from './scraper.service';

describe('ScraperService', () => {
  let modulo: TestingModule | undefined;

  afterEach(async () => {
    await modulo?.close();
    modulo = undefined;
  });

  it('COL-01 coleta 1 página de livros com os campos tratados', async () => {
    modulo = await criarModuloColeta();

    const resultado = await modulo.get(ScraperService).coletar(ALVOS.livros, 1);

    expect(resultado.paginasLidas).toBe(1);
    expect(resultado.erro).toBeUndefined();
    expect(resultado.itens).toHaveLength(20);
    expect(resultado.itens[0]).toEqual({
      urlOrigem: 'https://books.toscrape.com/',
      dados: {
        titulo: 'A Light in the Attic',
        preco: 51.77,
        disponibilidade: 'In stock',
        nota: 3,
        link: 'https://books.toscrape.com/catalogue/a-light-in-the-attic_1000/index.html',
      },
    });
  });

  it('COL-02 monta o link absoluto a partir da URL da página 2', async () => {
    modulo = await criarModuloColeta();

    const { itens } = await modulo.get(ScraperService).coletar(ALVOS.livros, 2);

    // Na página 2 o href é só "in-her-wake_980/index.html" (relativo a /catalogue/).
    expect(itens[20].dados.titulo).toBe('In Her Wake');
    expect(itens[20].dados.link).toBe('https://books.toscrape.com/catalogue/in-her-wake_980/index.html');
  });

  it('COL-03 segue a próxima página e devolve 40 itens, cada um com a URL de onde veio', async () => {
    modulo = await criarModuloColeta();

    const resultado = await modulo.get(ScraperService).coletar(ALVOS.livros, 2);

    expect(resultado.paginasLidas).toBe(2);
    expect(resultado.itens).toHaveLength(40);
    expect(resultado.itens.slice(0, 20).every((i) => i.urlOrigem === 'https://books.toscrape.com/')).toBe(true);
    expect(resultado.itens.slice(20).every((i) => i.urlOrigem === 'https://books.toscrape.com/catalogue/page-2.html')).toBe(
      true,
    );
  });

  it('COL-04 para sem erro na última página do site, antes de chegar a N', async () => {
    modulo = await criarModuloColeta();
    // A página 50 é a última: não tem o link "next".
    const ultimaPagina = { ...ALVOS.livros, url: 'https://books.toscrape.com/catalogue/page-50.html' };

    const resultado = await modulo.get(ScraperService).coletar(ultimaPagina, 3);

    expect(resultado.erro).toBeUndefined();
    expect(resultado.paginasLidas).toBe(1);
    expect(resultado.itens).toHaveLength(20);
    expect(resultado.itens[0].dados.titulo).toBe('Frankenstein');
  });

  it('COL-18 página sem os itens falha citando a URL e o seletor, sem esperar mais que o TIMEOUT', async () => {
    modulo = await criarModuloColeta({
      ambiente: { TIMEOUT: 1000 },
      rotas: { corpos: { 'https://books.toscrape.com/': '<html><body><p>Em manutenção</p></body></html>' } },
    });

    const inicio = Date.now();
    const resultado = await modulo.get(ScraperService).coletar(ALVOS.livros, 2);

    expect(resultado.erro).toEqual({
      url: 'https://books.toscrape.com/',
      mensagem: 'Itens não encontrados em https://books.toscrape.com/: o seletor "article.product_pod" não apareceu em 1000 ms',
    });
    expect(resultado.itens).toHaveLength(0);
    expect(resultado.paginasLidas).toBe(0);
    expect(Date.now() - inicio).toBeLessThan(5000);
  });

  it('COL-19 uma página que falha no meio devolve o que já foi coletado e a URL da falha', async () => {
    modulo = await criarModuloColeta({ rotas: { semRedePara: ['https://books.toscrape.com/catalogue/page-2.html'] } });

    const resultado = await modulo.get(ScraperService).coletar(ALVOS.livros, 3);

    expect(resultado.itens).toHaveLength(20);
    expect(resultado.paginasLidas).toBe(1);
    expect(resultado.erro?.url).toBe('https://books.toscrape.com/catalogue/page-2.html');
    expect(resultado.erro?.mensagem).toContain('Não foi possível abrir https://books.toscrape.com/catalogue/page-2.html');
  });

  it('COL-08 executa o gancho antes com a página, antes de abrir a url do alvo', async () => {
    const registro = novoRegistro();
    modulo = await criarModuloColeta({ registro });
    // Alvo de teste: passa pela página de login (uma fixture) antes dos livros.
    let urlNoGancho = '';
    const alvo: Alvo = {
      ...ALVOS.livros,
      antes: async (pagina) => {
        await abrir(pagina, 'https://quotes.toscrape.com/login');
        urlNoGancho = pagina.url();
      },
    };

    const resultado = await modulo.get(ScraperService).coletar(alvo, 1);

    expect(urlNoGancho).toBe('https://quotes.toscrape.com/login');
    const login = registro.pedidas.indexOf('https://quotes.toscrape.com/login');
    const livros = registro.pedidas.indexOf('https://books.toscrape.com/');
    expect(login).toBeGreaterThanOrEqual(0);
    expect(login).toBeLessThan(livros);
    expect(resultado.itens).toHaveLength(20);
  });

  it('COL-08 se o gancho antes falha, a coleta para com o motivo e não abre a url do alvo', async () => {
    const registro = novoRegistro();
    modulo = await criarModuloColeta({ registro });
    const alvo: Alvo = {
      ...ALVOS.livros,
      antes: () => Promise.reject(new Error('cookie de sessão ausente')),
    };

    const resultado = await modulo.get(ScraperService).coletar(alvo, 1);

    expect(resultado.erro?.mensagem).toBe('Falha no gancho antes: cookie de sessão ausente');
    expect(resultado.itens).toHaveLength(0);
    expect(registro.pedidas).not.toContain('https://books.toscrape.com/');
  });

  it('COL-22 um livro sem href volta com o link vazio, para as saídas decidirem', async () => {
    modulo = await criarModuloColeta({ rotas: { corpos: { 'https://books.toscrape.com/': paginaComDoisSemLink() } } });

    const { itens } = await modulo.get(ScraperService).coletar(ALVOS.livros, 1);

    expect(itens).toHaveLength(20);
    expect(itens.filter((item) => item.dados.link === '')).toHaveLength(2);
  });
});

