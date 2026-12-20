import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Page } from 'playwright';
import { Ambiente } from '../config/ambiente';
import { abrir, primeiraLinha } from '../exemplos/exemplo';
import { PlaywrightService } from '../playwright/playwright.service';
import { Alvo } from './alvo';
import { extrairItens } from './extrair';

export interface ItemExtraido {
  /** URL da página de onde o item veio. */
  urlOrigem: string;
  dados: Record<string, unknown>;
}

export interface ResultadoColeta {
  itens: ItemExtraido[];
  paginasLidas: number;
  /** Preenchido quando a coleta parou por erro; os itens até ali continuam em `itens`. */
  erro?: { url: string; mensagem: string };
}

/**
 * Coleta genérica: navega, espera os itens, extrai e segue a paginação.
 * Não sabe nada de livros: tudo o que é específico do site está no Alvo.
 *
 * Não lança depois de abrir a página: um erro no meio vira `erro` no
 * resultado, junto com o que já foi coletado. Assim 3 páginas boas não se
 * perdem porque a 4ª caiu; quem decide o código de saída é o comando.
 */
@Injectable()
export class ScraperService {
  constructor(
    private readonly playwright: PlaywrightService,
    private readonly config: ConfigService<Ambiente, true>,
  ) {}

  async coletar(alvo: Alvo, paginas: number): Promise<ResultadoColeta> {
    const resultado: ResultadoColeta = { itens: [], paginasLidas: 0 };
    const pagina = await this.playwright.novaPagina();
    // A URL em uso a cada passo: é a que o erro vai citar.
    let urlAtual = alvo.url;
    try {
      // Gancho para sites que pedem um passo antes (login, aceitar cookies...).
      // Roda antes de abrir a url do alvo, na mesma página: o que ele deixar
      // (cookies de sessão, por exemplo) vale para a coleta.
      if (alvo.antes) {
        try {
          await alvo.antes(pagina);
        } catch (erro) {
          urlAtual = pagina.url();
          throw new Error(`Falha no gancho antes: ${primeiraLinha(erro)}`);
        }
      }
      urlAtual = alvo.url;
      await abrir(pagina, alvo.url);

      for (let i = 1; i <= paginas; i++) {
        await this.esperarItens(pagina, alvo, urlAtual);

        const urlOrigem = pagina.url();
        for (const dados of await extrairItens(pagina, alvo, urlOrigem)) {
          resultado.itens.push({ urlOrigem, dados });
        }
        resultado.paginasLidas++;

        if (i === paginas) break;
        const proxima = alvo.seletorProxima ? pagina.locator(alvo.seletorProxima) : undefined;
        // Sem link para a próxima: é a última página do site, não um erro.
        if (!proxima || (await proxima.count()) === 0) break;
        // goto no href em vez de click: a URL exata da próxima página fica à
        // mão, e é ela que a mensagem de erro cita se a página falhar.
        const href = (await proxima.first().getAttribute('href')) ?? '';
        urlAtual = new URL(href, pagina.url()).href;
        await abrir(pagina, urlAtual);
      }
    } catch (erro) {
      resultado.erro = { url: urlAtual, mensagem: primeiraLinha(erro) };
    } finally {
      // Contrato do PlaywrightService: quem pede a página fecha o contexto.
      await pagina.context().close();
    }
    return resultado;
  }

  /** Auto-wait explícito: espera o 1º item existir antes de ler a lista. */
  private async esperarItens(pagina: Page, alvo: Alvo, url: string): Promise<void> {
    try {
      await pagina.locator(alvo.seletorItens).first().waitFor();
    } catch {
      // O erro do Playwright fala de "locator.waitFor: Timeout"; a mensagem
      // nova diz o que importa para quem roda: qual página e qual seletor.
      const timeout = this.config.get('TIMEOUT', { infer: true });
      throw new Error(`Itens não encontrados em ${url}: o seletor "${alvo.seletorItens}" não apareceu em ${timeout} ms`);
    }
  }
}
