import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { criarModuloApi } from '../../test/modulo-api';
import { capturarConsole } from '../../test/modulo-coleta';
import { BancoService } from '../banco/banco.service';
import { ColetarCommand } from '../comandos/coletar.command';
import { ALVOS } from '../scraper/alvos';
import { ItemExtraido } from '../scraper/scraper.service';

function livro(n: number): ItemExtraido {
  return {
    urlOrigem: 'https://books.toscrape.com/',
    dados: { titulo: `Livro ${n}`, preco: n, disponibilidade: 'In stock', nota: 3, link: `https://books.toscrape.com/catalogue/livro-${n}/index.html` },
  };
}

describe('GET /itens', () => {
  let app: INestApplication | undefined;
  let url: string;
  let pasta: string;

  beforeEach(async () => {
    pasta = mkdtempSync(join(tmpdir(), 'api-itens-'));
    ({ app, url } = await criarModuloApi({ ambiente: { DB_PATH: join(pasta, 'teste.sqlite') } }));
  });

  afterEach(async () => {
    await app?.close();
    app = undefined;
    rmSync(pasta, { recursive: true, force: true });
  });

  it('API-03 responde 200 com alvo, total e itens em snake_case, sem hash, datas ISO, em ordem de id', async () => {
    await app!.get(BancoService).salvar(ALVOS.livros, [livro(1), livro(2)]);

    const resposta = await fetch(`${url}/itens?alvo=livros`);
    const corpo = await resposta.json();

    expect(resposta.status).toBe(200);
    expect(corpo.alvo).toBe('livros');
    expect(corpo.total).toBe(2);
    expect(corpo.itens).toHaveLength(2);
    expect(Object.keys(corpo.itens[0]).sort()).toEqual(['alvo', 'atualizado_em', 'criado_em', 'dados', 'id', 'url_origem']);
    expect(corpo.itens[0]).toMatchObject({ alvo: 'livros', url_origem: 'https://books.toscrape.com/', dados: livro(1).dados });
    for (const data of [corpo.itens[0].criado_em, corpo.itens[0].atualizado_em]) {
      expect(data).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    }
    expect(corpo.itens[0].id).toBeLessThan(corpo.itens[1].id);
  });

  it('API-04 depois de coletar 2 páginas, devolve os mesmos 40 links que estão no banco', async () => {
    const saida = capturarConsole();
    try {
      await app!.get(ColetarCommand).run(['livros'], { paginas: '2', saida: 'db' });
    } finally {
      saida.restaurar();
    }

    const corpo = await (await fetch(`${url}/itens?alvo=livros`)).json();

    const doBanco: { dados: string }[] = await app!.get(DataSource).query('SELECT dados FROM itens_coletados ORDER BY id');
    const linksDoBanco = doBanco.map((linha) => (JSON.parse(linha.dados) as { link: string }).link);
    expect(corpo.total).toBe(40);
    expect(corpo.itens.map((item: { dados: { link: string } }) => item.dados.link)).toEqual(linksDoBanco);
    expect(new Set(linksDoBanco).size).toBe(40);
  });

  it('API-05 devolve só os itens do alvo pedido, mesmo com outro alvo no banco', async () => {
    const banco = app!.get(BancoService);
    await banco.salvar(ALVOS.livros, [livro(1)]);
    await banco.salvar({ ...ALVOS.livros, nome: 'outro-alvo' }, [livro(2), livro(3)]);

    const corpo = await (await fetch(`${url}/itens?alvo=livros`)).json();

    expect(corpo.total).toBe(1);
    expect(corpo.itens.map((item: { alvo: string }) => item.alvo)).toEqual(['livros']);
  });

  it.each(['', '?alvo=', '?alvo=%20', '?alvo=livros&alvo=livros'])(
    'API-06 sem ?alvo= válido (%s) responde 400 com a lista de alvos',
    async (query) => {
      const resposta = await fetch(`${url}/itens${query}`);

      expect(resposta.status).toBe(400);
      expect(await resposta.json()).toEqual({ mensagem: 'Informe ?alvo=. Alvos disponíveis: livros' });
    },
  );

  it.each(['filmes', 'toString'])('API-07 alvo desconhecido (%s) responde 404 com a lista de alvos', async (alvo) => {
    const resposta = await fetch(`${url}/itens?alvo=${alvo}`);

    expect(resposta.status).toBe(404);
    expect(await resposta.json()).toEqual({ mensagem: `Alvo desconhecido: "${alvo}". Alvos disponíveis: livros` });
  });

  it('API-08 alvo existente sem nada coletado responde 200 com total 0 e itens vazios', async () => {
    const resposta = await fetch(`${url}/itens?alvo=livros`);

    expect(resposta.status).toBe(200);
    expect(await resposta.json()).toEqual({ alvo: 'livros', total: 0, itens: [] });
  });

  it('API-09 limite e offset devolvem uma janela dos itens, com total contando todos', async () => {
    await app!.get(BancoService).salvar(ALVOS.livros, Array.from({ length: 150 }, (_, i) => livro(i + 1)));
    const titulos = (corpo: { itens: { dados: { titulo: string } }[] }) => corpo.itens.map((item) => item.dados.titulo);

    const padrao = await (await fetch(`${url}/itens?alvo=livros`)).json();
    expect(padrao.total).toBe(150);
    expect(padrao.itens).toHaveLength(100);
    expect(titulos(padrao)[0]).toBe('Livro 1');

    const janela = await (await fetch(`${url}/itens?alvo=livros&limite=5&offset=10`)).json();
    expect(janela.total).toBe(150);
    expect(titulos(janela)).toEqual(['Livro 11', 'Livro 12', 'Livro 13', 'Livro 14', 'Livro 15']);

    const fim = await (await fetch(`${url}/itens?alvo=livros&offset=140`)).json();
    expect(fim.itens).toHaveLength(10);
  });

  it.each([
    ['limite', '0', 'limite inválido: "0" (use um inteiro de 1 a 1000)'],
    ['limite', '1001', 'limite inválido: "1001" (use um inteiro de 1 a 1000)'],
    ['limite', 'abc', 'limite inválido: "abc" (use um inteiro de 1 a 1000)'],
    ['limite', '2.5', 'limite inválido: "2.5" (use um inteiro de 1 a 1000)'],
    ['offset', '-1', 'offset inválido: "-1" (use um inteiro maior ou igual a 0)'],
    ['offset', 'x', 'offset inválido: "x" (use um inteiro maior ou igual a 0)'],
  ])('API-10 %s=%s responde 400 com o valor e o que é aceito', async (nome, valor, mensagem) => {
    const resposta = await fetch(`${url}/itens?alvo=livros&${nome}=${valor}`);

    expect(resposta.status).toBe(400);
    expect(await resposta.json()).toEqual({ mensagem });
  });
});

