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
});
