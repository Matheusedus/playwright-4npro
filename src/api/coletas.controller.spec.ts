import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { criarModuloApi, OpcoesModuloApi } from '../../test/modulo-api';
import { novoRegistro, RegistroRotas } from '../../test/rotas';

describe('POST /coletas/:alvo', () => {
  let app: INestApplication | undefined;
  let url: string;
  let pasta: string;
  let dbPath: string;
  let registro: RegistroRotas;
  const pastaOriginal = process.cwd();

  // O Excel vai para exports/ da pasta atual: cada teste numa pasta vazia.
  beforeEach(() => {
    pasta = mkdtempSync(join(tmpdir(), 'api-coletas-'));
    process.chdir(pasta);
    dbPath = join(pasta, 'teste.sqlite');
    registro = novoRegistro();
  });

  afterEach(async () => {
    await app?.close();
    app = undefined;
    process.chdir(pastaOriginal);
    rmSync(pasta, { recursive: true, force: true });
  });

  async function subir(opcoes: Partial<OpcoesModuloApi> = {}): Promise<void> {
    ({ app, url } = await criarModuloApi({
      registro,
      ...opcoes,
      ambiente: { DB_PATH: dbPath, ...opcoes.ambiente },
    }));
  }

  function postJson(caminho: string, corpo?: unknown): Promise<Response> {
    return fetch(`${url}${caminho}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
  }

  it('API-11 coleta e responde 201 com o resumo em snake_case, banco e Excel', async () => {
    await subir();

    const resposta = await postJson('/coletas/livros', { paginas: 2, saida: 'ambos' });
    const corpo = await resposta.json();

    expect(resposta.status).toBe(201);
    expect(corpo).toMatchObject({
      alvo: 'livros',
      paginas_lidas: 2,
      itens_coletados: 40,
      banco: { novos: 40, atualizados: 0, ignorados: 0, caminho: dbPath },
    });
    expect(corpo.excel.caminho).toMatch(/^exports\/livros_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.xlsx$/);
    expect(typeof corpo.duracao_s).toBe('number');
    expect(corpo.erro).toBeUndefined();
  });

  it('API-11 banco só aparece quando a saída inclui o banco, excel só quando inclui o Excel', async () => {
    await subir();

    const soBanco = await (await postJson('/coletas/livros', { saida: 'db' })).json();
    const soExcel = await (await postJson('/coletas/livros', { saida: 'excel' })).json();

    expect(soBanco.banco).toBeDefined();
    expect(soBanco).not.toHaveProperty('excel');
    expect(soExcel.excel).toBeDefined();
    expect(soExcel).not.toHaveProperty('banco');
  });

  it.each([
    ['sem corpo', undefined],
    ['com {}', {}],
  ])('API-12 %s coleta 1 página com a SAIDA do .env', async (_nome, corpo) => {
    await subir({ ambiente: { DB_PATH: dbPath, SAIDA: 'db' } });

    const resposta = await postJson('/coletas/livros', corpo);
    const resumo = await resposta.json();

    expect(resposta.status).toBe(201);
    expect(resumo.paginas_lidas).toBe(1);
    expect(resumo.itens_coletados).toBe(20);
    expect(resumo.banco).toBeDefined();
    expect(resumo).not.toHaveProperty('excel');
  });

  it.each([
    [{ paginas: 0 }, '--paginas inválido: "0" (use um inteiro de 1 a 50)'],
    [{ paginas: 51 }, '--paginas inválido: "51" (use um inteiro de 1 a 50)'],
    [{ paginas: 2.5 }, '--paginas inválido: "2.5" (use um inteiro de 1 a 50)'],
    [{ paginas: 'abc' }, '--paginas inválido: "abc" (use um inteiro de 1 a 50)'],
    [{ paginas: null }, '--paginas inválido: "null" (use um inteiro de 1 a 50)'],
    [{ saida: 'csv' }, '--saida inválida: "csv" (use excel, db ou ambos)'],
    [{ saida: 5 }, '--saida inválida: "5" (use excel, db ou ambos)'],
  ])('API-13 corpo %j responde 400 com a mensagem da CLI, sem abrir o navegador', async (corpo, mensagem) => {
    await subir();

    const resposta = await postJson('/coletas/livros', corpo);

    expect(resposta.status).toBe(400);
    expect(await resposta.json()).toEqual({ mensagem });
    expect(registro.paginas).toHaveLength(0);
  });

  it.each(['filmes', 'toString'])('API-14 alvo desconhecido (%s) responde 404, sem abrir o navegador', async (alvo) => {
    await subir();

    const resposta = await postJson(`/coletas/${alvo}`, { paginas: 1 });

    expect(resposta.status).toBe(404);
    expect(await resposta.json()).toEqual({ mensagem: `Alvo desconhecido: "${alvo}". Alvos disponíveis: livros` });
    expect(registro.paginas).toHaveLength(0);
  });

  it('API-15 coleta que parou no meio responde 502 com o que foi salvo e o erro', async () => {
    await subir({ rotas: { semRedePara: ['https://books.toscrape.com/catalogue/page-2.html'] } });

    const resposta = await postJson('/coletas/livros', { paginas: 3, saida: 'db' });
    const corpo = await resposta.json();

    expect(resposta.status).toBe(502);
    expect(corpo.itens_coletados).toBe(20);
    expect(corpo.banco).toMatchObject({ novos: 20 });
    expect(corpo.erro.url).toBe('https://books.toscrape.com/catalogue/page-2.html');
    expect(corpo.erro.mensagem).toContain('Não foi possível abrir https://books.toscrape.com/catalogue/page-2.html');
  });

  it('API-15 saída que falhou responde 502 com { falhou } no lugar dela e a outra gravada', async () => {
    // A pasta do banco não pode ser criada: no caminho há um arquivo comum.
    writeFileSync(join(pasta, 'arquivo'), '');
    await subir({ ambiente: { DB_PATH: join(pasta, 'arquivo', 'teste.sqlite') } });

    const resposta = await postJson('/coletas/livros', { saida: 'ambos' });
    const corpo = await resposta.json();

    expect(resposta.status).toBe(502);
    expect(corpo.banco.falhou).toContain('EEXIST');
    expect(corpo.excel.caminho).toMatch(/^exports\/livros_/);
    expect(corpo).not.toHaveProperty('erro');
  });

  it.each([
    ['um array', 'application/json', '[1,2]'],
    ['uma chave desconhecida', 'application/json', '{"pagnas":50}'],
    ['urlencoded (curl -d sem Content-Type)', 'application/x-www-form-urlencoded', '{"paginas":2}'],
    ['texto', 'text/plain', 'paginas=2'],
    // Estes três o Express recusa antes do controller, ao ler o JSON.
    ['JSON quebrado', 'application/json', '{"paginas":'],
    ['null', 'application/json', 'null'],
    ['uma string JSON', 'application/json', '"abc"'],
  ])('API-19 corpo com %s responde 400, sem abrir o navegador', async (_nome, tipo, corpo) => {
    await subir();

    const resposta = await fetch(`${url}/coletas/livros`, { method: 'POST', headers: { 'Content-Type': tipo }, body: corpo });
    const resultado = await resposta.json();

    expect(resposta.status).toBe(400);
    expect(resultado.mensagem).toMatch(/^Corpo inválido: envie um objeto JSON com paginas e\/ou saida \(recebido: .*\)$/);
    expect(registro.paginas).toHaveLength(0);
  });

  it('API-16 um 2º POST do mesmo alvo durante a coleta responde 409, sem abrir outra página; API-17 depois do fim aceita', async () => {
    let soltar!: () => void;
    const segurar = new Promise<void>((resolve) => (soltar = resolve));
    await subir({ rotas: { segurar } });

    const primeira = postJson('/coletas/livros', { saida: 'db' });
    // Espera a 1ª coleta chegar ao site (presa na rota): ela está em andamento.
    while (!registro.pedidas.includes('https://books.toscrape.com/')) await new Promise((r) => setTimeout(r, 20));

    const segunda = await postJson('/coletas/livros', { saida: 'db' });
    expect(segunda.status).toBe(409);
    expect(await segunda.json()).toEqual({ mensagem: 'Já existe uma coleta de livros em andamento' });
    expect(registro.paginas).toHaveLength(1);

    soltar();
    expect((await primeira).status).toBe(201);
    const terceira = await postJson('/coletas/livros', { saida: 'db' });
    expect(terceira.status).toBe(201);
  });

  it('API-17 depois de uma coleta que falhou, um novo POST do mesmo alvo é aceito', async () => {
    await subir({ rotas: { semRede: true } });

    expect((await postJson('/coletas/livros', { saida: 'db' })).status).toBe(502);
    const depois = await postJson('/coletas/livros', { saida: 'db' });

    expect(depois.status).not.toBe(409);
    expect(registro.paginas).toHaveLength(2);
  });
});

