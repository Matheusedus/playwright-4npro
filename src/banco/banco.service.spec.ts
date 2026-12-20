import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { Ambiente, validarAmbiente } from '../config/ambiente';
import { ALVOS } from '../scraper/alvos';
import { ItemExtraido } from '../scraper/scraper.service';
import { BancoModule } from './banco.module';
import { BancoService, hashDaChave } from './banco.service';

function livro(n: number, preco = 10 + n): ItemExtraido {
  return {
    urlOrigem: 'https://books.toscrape.com/',
    dados: { titulo: `Livro ${n}`, preco, disponibilidade: 'In stock', nota: 3, link: `https://books.toscrape.com/catalogue/livro-${n}/index.html` },
  };
}

describe('BancoService', () => {
  let modulo: TestingModule | undefined;
  let pasta: string;

  beforeEach(() => {
    pasta = mkdtempSync(join(tmpdir(), 'banco-'));
  });

  afterEach(async () => {
    await modulo?.close();
    modulo = undefined;
    rmSync(pasta, { recursive: true, force: true });
  });

  // Banco num arquivo temporário; ambiente define DB_PATH e NODE_ENV do teste.
  async function criar(ambiente: Partial<Ambiente> = {}): Promise<TestingModule> {
    modulo = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          validate: () => ({ ...validarAmbiente({}), DB_PATH: join(pasta, 'banco.sqlite'), ...ambiente }),
        }),
        BancoModule,
      ],
    }).compile();
    return modulo;
  }

  function sql(consulta: string, ...parametros: unknown[]): Promise<Record<string, unknown>[]> {
    return modulo!.get(DataSource).query(consulta, parametros);
  }

  it('COL-12 grava cada item em itens_coletados com as colunas em snake_case, criando a pasta do DB_PATH', async () => {
    const dbPath = join(pasta, 'sub', 'pasta', 'banco.sqlite');
    const m = await criar({ DB_PATH: dbPath });

    await m.get(BancoService).salvar(ALVOS.livros, [livro(1), livro(2)]);

    expect(existsSync(dbPath)).toBe(true);
    const colunas = (await sql('PRAGMA table_info(itens_coletados)')).map((c) => c.name);
    expect(colunas).toEqual(['id', 'alvo', 'url_origem', 'dados', 'hash', 'criado_em', 'atualizado_em']);
    const linhas = await sql('SELECT alvo, url_origem, dados, hash FROM itens_coletados ORDER BY id');
    expect(linhas).toHaveLength(2);
    expect(linhas[0].alvo).toBe('livros');
    expect(linhas[0].url_origem).toBe('https://books.toscrape.com/');
    expect(JSON.parse(String(linhas[0].dados))).toEqual(livro(1).dados);
  });

  it('COL-13 ao gravar de novo o mesmo item, atualiza a linha em vez de criar outra', async () => {
    const m = await criar();
    const banco = m.get(BancoService);

    expect(await banco.salvar(ALVOS.livros, [livro(1), livro(2)])).toEqual({ novos: 2, atualizados: 0, ignorados: 0 });
    const [antes] = await sql("SELECT id, criado_em, atualizado_em FROM itens_coletados WHERE dados LIKE '%Livro 1%'");
    // Espera para a nova data ser visivelmente diferente.
    await new Promise((resolve) => setTimeout(resolve, 1100));

    // O livro 1 voltou com outro preço e de outra página; o 3 é novo.
    const mudado = { ...livro(1, 99), urlOrigem: 'https://books.toscrape.com/catalogue/page-2.html' };
    expect(await banco.salvar(ALVOS.livros, [mudado, livro(3)])).toEqual({ novos: 1, atualizados: 1, ignorados: 0 });

    expect(await sql('SELECT COUNT(*) AS total FROM itens_coletados')).toEqual([{ total: 3 }]);
    const [depois] = await sql("SELECT id, url_origem, dados, criado_em, atualizado_em FROM itens_coletados WHERE dados LIKE '%Livro 1%'");
    expect(depois.id).toBe(antes.id);
    expect(JSON.parse(String(depois.dados)).preco).toBe(99);
    expect(depois.url_origem).toBe('https://books.toscrape.com/catalogue/page-2.html');
    expect(new Date(String(depois.criado_em)).getTime()).toBe(new Date(String(antes.criado_em)).getTime());
    expect(new Date(String(depois.atualizado_em)).getTime()).toBeGreaterThan(new Date(String(antes.atualizado_em)).getTime());
  });

  it('COL-13 rodar a mesma coleta de 40 itens duas vezes deixa 40 linhas', async () => {
    const m = await criar();
    const quarenta = Array.from({ length: 40 }, (_, i) => livro(i + 1));

    await m.get(BancoService).salvar(ALVOS.livros, quarenta);
    expect(await m.get(BancoService).salvar(ALVOS.livros, quarenta)).toEqual({ novos: 0, atualizados: 40, ignorados: 0 });

    expect(await sql('SELECT COUNT(*) AS total FROM itens_coletados')).toEqual([{ total: 40 }]);
  });

  it('COL-13 duas coletas em processos separados (cada uma com a sua conexão) também não duplicam', async () => {
    const dbPath = join(pasta, 'banco.sqlite');
    const quarenta = Array.from({ length: 40 }, (_, i) => livro(i + 1));
    // Como duas execuções da CLI: a 2ª abre o arquivo do zero, sem nada em memória.
    const primeira = await criar({ DB_PATH: dbPath });
    await primeira.get(BancoService).salvar(ALVOS.livros, quarenta);
    await primeira.close();

    const segunda = await criar({ DB_PATH: dbPath });
    expect(await segunda.get(BancoService).salvar(ALVOS.livros, quarenta)).toEqual({ novos: 0, atualizados: 40, ignorados: 0 });

    expect(await sql('SELECT COUNT(*) AS total FROM itens_coletados')).toEqual([{ total: 40 }]);
  });

  it('COL-14 usa como hash o SHA-256 do link', async () => {
    const m = await criar();

    await m.get(BancoService).salvar(ALVOS.livros, [livro(1)]);

    const [linha] = await sql('SELECT hash FROM itens_coletados');
    // SHA-256 conhecido de "abc", para conferir que hashDaChave é mesmo SHA-256 em hex.
    expect(hashDaChave('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(linha.hash).toBe(hashDaChave('https://books.toscrape.com/catalogue/livro-1/index.html'));
  });

  it('COL-14 o banco recusa o mesmo par (alvo, hash) e aceita o mesmo hash em outro alvo', async () => {
    const m = await criar();
    await m.get(BancoService).salvar(ALVOS.livros, [livro(1)]);
    const [{ hash }] = await sql('SELECT hash FROM itens_coletados');

    const inserir = (alvo: string) =>
      sql("INSERT INTO itens_coletados (alvo, url_origem, dados, hash) VALUES (?, 'x', '{}', ?)", alvo, hash);

    await expect(inserir('livros')).rejects.toThrow('UNIQUE constraint failed');
    await expect(inserir('outro-alvo')).resolves.toBeDefined();
  });

  it('COL-16 fora de produção cria a tabela automaticamente (synchronize)', async () => {
    const m = await criar({ NODE_ENV: 'development' });

    await m.get(BancoService).salvar(ALVOS.livros, [livro(1)]);

    expect(await sql('SELECT COUNT(*) AS total FROM itens_coletados')).toEqual([{ total: 1 }]);
  });

  it('COL-16 com NODE_ENV=production não altera o esquema: num banco vazio a tabela não existe', async () => {
    const m = await criar({ NODE_ENV: 'production' });

    await expect(m.get(BancoService).salvar(ALVOS.livros, [livro(1)])).rejects.toThrow('no such table: itens_coletados');
  });

  it('COL-16 NODE_ENV=production escrito no .env chega à config', () => {
    // O validate do @nestjs/config só entrega as chaves que validarAmbiente devolve.
    expect(validarAmbiente({ NODE_ENV: 'production' }).NODE_ENV).toBe('production');
  });
});
