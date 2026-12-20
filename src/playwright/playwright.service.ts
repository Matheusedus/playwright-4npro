import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Browser, chromium, Page } from 'playwright';
import { Ambiente } from '../config/ambiente';

/**
 * Dono único do navegador na app.
 *
 * A hierarquia do Playwright é: Browser (o processo do Chromium) → BrowserContext
 * (uma "janela anônima": cookies e sessão próprios) → Page (uma aba).
 * Abrir o Browser é caro (centenas de ms), então ele é aberto uma vez só, na
 * primeira página pedida, e reaproveitado. Cada página ganha um contexto novo,
 * que é barato, para que quem pediu uma página não veja os cookies de outro.
 *
 * Contrato: quem pede uma página fecha o contexto dela com
 * `await page.context().close()` quando termina. O que sobrar é fechado junto
 * com o navegador no onModuleDestroy.
 */
@Injectable()
export class PlaywrightService implements OnModuleDestroy {
  // Guardamos a *promessa* do lançamento, não só o Browser: dois pedidos que
  // chegam juntos esperam o mesmo lançamento em vez de abrir dois navegadores.
  private lancamento?: Promise<Browser>;
  private aberto?: Browser;
  // Ligado no início do onModuleDestroy. Depois disso nenhum navegador novo
  // pode abrir: ninguém mais o fecharia e o processo ficaria preso.
  private encerrando = false;

  // ConfigService<Ambiente, true>: o "true" diz que a config já foi validada,
  // então get() devolve o tipo certo (boolean, number) e nunca undefined.
  constructor(private readonly config: ConfigService<Ambiente, true>) {}

  /** O navegador aberto, ou undefined se nenhuma página foi pedida ainda. */
  get navegador(): Browser | undefined {
    return this.aberto;
  }

  /** Abre o navegador se preciso e devolve uma aba nova, num contexto novo. */
  async novaPagina(): Promise<Page> {
    if (this.encerrando) throw new Error('PlaywrightService encerrado: a app está fechando');
    const navegador = await this.obterNavegador();
    const contexto = await navegador.newContext();
    const pagina = await contexto.newPage();
    // Vale para todas as ações e esperas desta página (click, fill, waitFor...).
    pagina.setDefaultTimeout(this.config.get('TIMEOUT', { infer: true }));
    return pagina;
  }

  /**
   * Lifecycle hook do Nest: roda quando a app é fechada (app.close()).
   * O nest-commander chama app.close() ao fim de todo comando, então é aqui
   * que garantimos que nenhum Chromium fica aberto depois que a CLI termina.
   */
  async onModuleDestroy(): Promise<void> {
    this.encerrando = true;
    const lancamento = this.lancamento;
    this.lancamento = undefined;
    this.aberto = undefined;
    if (!lancamento) return;
    // Se o lançamento falhou não há navegador para fechar; o erro já foi
    // entregue a quem pediu a página, então aqui ele é só ignorado.
    const navegador = await lancamento.catch(() => undefined);
    await navegador?.close();
  }

  private obterNavegador(): Promise<Browser> {
    // A promessa é criada de forma síncrona: não há um "await" entre conferir e
    // atribuir, então um segundo pedido sempre encontra a promessa do primeiro.
    if (!this.lancamento) {
      // Por padrão o Playwright trata Ctrl+C/SIGTERM sozinho: fecha o navegador
      // e chama process.exit(130). Na CLI é isso que queremos (um Ctrl+C no
      // meio de uma coleta não deixa Chromium órfão). No servidor quem trata é
      // o Nest (enableShutdownHooks), que fecha tudo na ordem e sai com 0; os
      // dois juntos disputariam o encerramento.
      const sinaisDoPlaywright = this.config.get('SINAIS_PELO_NEST', { infer: true }) !== true;
      this.lancamento = chromium
        .launch({
          headless: this.config.get('HEADLESS', { infer: true }),
          slowMo: this.config.get('SLOW_MO', { infer: true }),
          handleSIGINT: sinaisDoPlaywright,
          handleSIGTERM: sinaisDoPlaywright,
          handleSIGHUP: sinaisDoPlaywright,
        })
        .then((navegador) => {
          this.aberto = navegador;
          // Se o Chromium cair (ou for fechado por fora), esquecemos este
          // navegador: o próximo pedido abre outro em vez de usar um morto.
          navegador.on('disconnected', () => {
            if (this.aberto === navegador) {
              this.aberto = undefined;
              this.lancamento = undefined;
            }
          });
          return navegador;
        })
        .catch((erro: unknown) => {
          // Descarta a promessa que falhou, para o próximo pedido tentar de novo.
          this.lancamento = undefined;
          throw traduzirErroDeLancamento(erro);
        });
    }
    return this.lancamento;
  }
}

// O erro do Playwright quando o navegador não foi baixado começa com
// "browserType.launch: Executable doesn't exist at ..." e sugere
// `npx playwright install` (todos os navegadores). Trocamos por uma mensagem
// que diz exatamente o comando deste projeto, que só usa o Chromium.
function traduzirErroDeLancamento(erro: unknown): unknown {
  if (erro instanceof Error && erro.message.includes("Executable doesn't exist")) {
    const original = erro.message.split('\n')[0];
    return new Error(`Chromium não encontrado. Rode: npx playwright install chromium\n(${original})`);
  }
  return erro;
}
