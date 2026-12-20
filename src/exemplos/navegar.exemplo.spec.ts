import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TestingModule } from '@nestjs/testing';
import { capturarSaida, criarModuloExemplos } from '../../test/modulo-exemplos';
import { instalarRotas } from '../../test/rotas';
import { NavegarExemplo } from './navegar.exemplo';

// O PNG sempre começa com estes 8 bytes: prova que o arquivo é uma imagem.
const ASSINATURA_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe('exemplo navegar', () => {
  let modulo: TestingModule | undefined;
  const pastaOriginal = process.cwd();
  let pastaTemporaria: string;

  // O print vai para prints/ relativo à pasta atual. Cada teste roda numa
  // pasta temporária vazia: prova que prints/ é criada e não suja o repo.
  beforeEach(() => {
    pastaTemporaria = mkdtempSync(join(tmpdir(), 'navegar-'));
    process.chdir(pastaTemporaria);
  });

  afterEach(async () => {
    process.chdir(pastaOriginal);
    rmSync(pastaTemporaria, { recursive: true, force: true });
    await modulo?.close();
    modulo = undefined;
  });

  async function executar(headless = true): Promise<string[]> {
    modulo = await criarModuloExemplos({}, undefined, { HEADLESS: headless });
    const { linhas, saida } = capturarSaida();
    await modulo.get(NavegarExemplo).executar(saida, (pagina) => instalarRotas(pagina).then(() => undefined));
    return linhas;
  }

  it('EX-03 abre a loja e imprime o título da página', async () => {
    const linhas = await executar();

    expect(linhas).toContain('Título: All products | Books to Scrape - Sandbox');
  });

  it('EX-04 salva o print da página inteira em prints/navegar.png, criando a pasta', async () => {
    expect(existsSync('prints')).toBe(false);

    const linhas = await executar();

    expect(linhas).toContain('Print salvo em prints/navegar.png');
    const arquivo = readFileSync(join(pastaTemporaria, 'prints', 'navegar.png'));
    expect(arquivo.subarray(0, 8).equals(ASSINATURA_PNG)).toBe(true);
    // Página inteira (fullPage): a imagem tem a altura do documento, bem mais
    // alta que a janela padrão de 720 px. A altura fica nos bytes 20-23 do PNG.
    expect(arquivo.readUInt32BE(20)).toBeGreaterThan(720);
  });

  it('EX-05 imprime browser, contexto e página, nessa ordem, com o modo headless', async () => {
    const linhas = await executar(true);

    expect(linhas.slice(0, 3)).toEqual(['1. Browser aberto (headless)', '2. Contexto criado', '3. Página aberta']);
  });

  it('EX-05 informa o modo com janela quando HEADLESS=false', async () => {
    // Precisa de uma tela (DISPLAY/Wayland): a janela pisca por um instante.
    const linhas = await executar(false);

    expect(linhas[0]).toBe('1. Browser aberto (com janela)');
  });
});

describe('prints/ no git', () => {
  it('EX-15 mantém prints/ fora do git', () => {
    // git check-ignore imprime o caminho quando ele é ignorado (e sai com 1 quando não é).
    const saida = execFileSync('git', ['check-ignore', 'prints/navegar.png'], { cwd: join(__dirname, '..', '..') });
    expect(saida.toString().trim()).toBe('prints/navegar.png');
  });
});
