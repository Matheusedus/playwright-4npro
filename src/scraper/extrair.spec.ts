import { Browser, chromium, Page } from 'playwright';
import { ALVOS } from './alvos';
import { extrairItens } from './extrair';

// HTML de exemplo com a mesma marcação de books.toscrape.com, como se fosse a
// página 3: os hrefs são relativos a /catalogue/ (um deles com "../").
const HTML_EXEMPLO = `
<ol class="row">
  <li><article class="product_pod">
    <p class="star-rating Three"></p>
    <h3><a href="a-light-in-the-attic_1000/index.html" title="A Light in the Attic">A Light in the ...</a></h3>
    <div class="product_price">
      <p class="price_color">£51.77</p>
      <p class="instock availability">
          <i class="icon-ok"></i>
          In stock
      </p>
    </div>
  </article></li>
  <li><article class="product_pod">
    <p class="star-rating Five"></p>
    <h3><a href="../sapiens_996/index.html" title="Sapiens">Sapiens</a></h3>
    <div class="product_price">
      <p class="price_color">£54.23</p>
      <p class="instock availability">In stock</p>
    </div>
  </article></li>
</ol>`;

describe('extrairItens', () => {
  let navegador: Browser;
  let pagina: Page;

  beforeAll(async () => {
    navegador = await chromium.launch();
  });
  afterAll(async () => {
    await navegador.close();
  });
  beforeEach(async () => {
    pagina = await navegador.newPage();
  });
  afterEach(async () => {
    await pagina.close();
  });

  it('COL-09 extrai os campos de um HTML de exemplo com page.setContent(), sem internet', async () => {
    // setContent carrega o HTML direto na página: nenhuma requisição sai.
    await pagina.setContent(HTML_EXEMPLO);

    const itens = await extrairItens(pagina, ALVOS.livros, 'https://books.toscrape.com/catalogue/page-3.html');

    expect(itens).toEqual([
      {
        titulo: 'A Light in the Attic',
        preco: 51.77,
        disponibilidade: 'In stock',
        nota: 3,
        link: 'https://books.toscrape.com/catalogue/a-light-in-the-attic_1000/index.html',
      },
      {
        titulo: 'Sapiens',
        preco: 54.23,
        disponibilidade: 'In stock',
        nota: 5,
        link: 'https://books.toscrape.com/sapiens_996/index.html',
      },
    ]);
  });

  it('COL-09 deixa vazio, sem esperar o TIMEOUT, um campo que o item não tem', async () => {
    await pagina.setContent('<article class="product_pod"><h3><a href="x.html" title="Sem preço">x</a></h3></article>');
    pagina.setDefaultTimeout(10000);

    const inicio = Date.now();
    const [item] = await extrairItens(pagina, ALVOS.livros, 'https://books.toscrape.com/');

    expect(item.titulo).toBe('Sem preço');
    expect(item.disponibilidade).toBe('');
    expect(item.nota).toBeNull();
    expect(Date.now() - inicio).toBeLessThan(5000);
  });
});
