import { Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Ambiente } from '../config/ambiente';

/** Baixa o HTML de uma URL, como um navegador faria, mas sem executar JavaScript. */
export type BuscarHtml = (url: string) => Promise<string>;

// Token de injeção: o Nest não injeta funções pelo tipo (tipos somem no
// JavaScript), então o provider é registrado com este símbolo e quem precisa
// pede @Inject(BUSCAR_HTML). Nos testes, overrideProvider(BUSCAR_HTML) troca a
// função de verdade por uma que devolve o HTML salvo, sem rede.
export const BUSCAR_HTML = Symbol('BUSCAR_HTML');

export const buscarHtmlProvider: Provider = {
  provide: BUSCAR_HTML,
  inject: [ConfigService],
  // useFactory: o Nest chama esta função uma vez, já com o ConfigService, e
  // injeta o que ela devolver.
  useFactory: (config: ConfigService<Ambiente, true>): BuscarHtml => {
    return async (url) => {
      // fetch() do Node não tem timeout próprio; o AbortSignal cancela a
      // requisição depois de TIMEOUT ms, como as ações do Playwright.
      const resposta = await fetch(url, { signal: AbortSignal.timeout(config.get('TIMEOUT', { infer: true })) });
      // fetch() não lança erro em 404 ou 500: um HTML de erro viraria "0 citações".
      if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
      return resposta.text();
    };
  },
};
