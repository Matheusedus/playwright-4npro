import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { Ambiente, validarAmbiente } from '../config/ambiente';
import { PlaywrightService } from './playwright.service';

// Monta um módulo Nest mínimo só com a config e o PlaywrightService.
// - ignoreEnvFile: o .env da máquina não interfere no teste;
// - validate: devolve o ambiente que o teste quer, partindo dos padrões reais
//   (validarAmbiente({})) e sobrescrevendo só o que interessa ao caso.
async function criarModulo(ambiente: Partial<Ambiente> = {}): Promise<TestingModule> {
  return Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        ignoreEnvFile: true,
        validate: () => ({ ...validarAmbiente({}), ...ambiente }),
      }),
    ],
    providers: [PlaywrightService],
  }).compile();
}

describe('PlaywrightService', () => {
  let modulo: TestingModule | undefined;

  // Fecha o módulo mesmo se o teste falhar no meio; module.close() dispara o
  // onModuleDestroy, e sem isso um Chromium ficaria aberto e prenderia o Jest.
  afterEach(async () => {
    await modulo?.close();
    modulo = undefined;
  });

  it('BASE-05 abre o Chromium em modo headless quando HEADLESS=true', async () => {
    modulo = await criarModulo({ HEADLESS: true });
    const pagina = await modulo.get(PlaywrightService).novaPagina();

    // O user agent do Chromium sem janela se identifica como "HeadlessChrome".
    const userAgent = await pagina.evaluate(() => navigator.userAgent);
    expect(userAgent).toContain('HeadlessChrome');
  });

  it('BASE-05 abre o Chromium com janela quando HEADLESS=false', async () => {
    // Precisa de uma tela (DISPLAY/Wayland): a janela pisca por um instante.
    modulo = await criarModulo({ HEADLESS: false });
    const pagina = await modulo.get(PlaywrightService).novaPagina();

    const userAgent = await pagina.evaluate(() => navigator.userAgent);
    expect(userAgent).not.toContain('HeadlessChrome');
  });

  it('BASE-05 aplica SLOW_MO como atraso em cada ação', async () => {
    modulo = await criarModulo({ SLOW_MO: 400 });
    const pagina = await modulo.get(PlaywrightService).novaPagina();
    await pagina.setContent('<button>ok</button>');

    // Com slowMo, o Playwright espera SLOW_MO ms em cada ação; um clique sozinho
    // levaria poucos milissegundos.
    const inicio = Date.now();
    await pagina.click('button');
    expect(Date.now() - inicio).toBeGreaterThanOrEqual(400);
  });

  it('BASE-05 usa TIMEOUT como timeout padrão da página', async () => {
    modulo = await criarModulo({ TIMEOUT: 1234 });
    const pagina = await modulo.get(PlaywrightService).novaPagina();
    await pagina.setContent('<p>sem o elemento procurado</p>');

    // O erro de timeout do Playwright cita o limite usado.
    await expect(pagina.waitForSelector('#nao-existe')).rejects.toThrow('Timeout 1234ms exceeded');
  });

  it('BASE-05 entrega cada página num contexto novo', async () => {
    modulo = await criarModulo();
    const service = modulo.get(PlaywrightService);
    const primeira = await service.novaPagina();
    const segunda = await service.novaPagina();

    // Contextos diferentes = cookies e sessão isolados entre quem pediu cada página.
    expect(primeira.context()).not.toBe(segunda.context());
  });

  it('BASE-07 fecha o navegador quando o módulo é destruído', async () => {
    modulo = await criarModulo();
    const service = modulo.get(PlaywrightService);
    await service.novaPagina();
    const navegador = service.navegador;
    expect(navegador?.isConnected()).toBe(true);

    await modulo.close();
    modulo = undefined;

    expect(navegador?.isConnected()).toBe(false);
  });
});
