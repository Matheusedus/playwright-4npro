import { Injectable } from '@nestjs/common';
import { abrir } from '../exemplos/exemplo';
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
 */
@Injectable()
export class ScraperService {
  constructor(private readonly playwright: PlaywrightService) {}

  async coletar(alvo: Alvo, paginas: number): Promise<ResultadoColeta> {
    const resultado: ResultadoColeta = { itens: [], paginasLidas: 0 };
    const pagina = await this.playwright.novaPagina();
    try {
      await abrir(pagina, alvo.url);

      for (let i = 1; i <= paginas; i++) {
        // Auto-wait explícito: espera o 1º item existir antes de ler a lista.
        await pagina.locator(alvo.seletorItens).first().waitFor();

        const urlOrigem = pagina.url();
        for (const dados of await extrairItens(pagina, alvo, urlOrigem)) {
          resultado.itens.push({ urlOrigem, dados });
        }
        resultado.paginasLidas++;

        if (i === paginas) break;
        const proxima = alvo.seletorProxima ? pagina.locator(alvo.seletorProxima) : undefined;
        // Sem link para a próxima: é a última página do site, não um erro.
        if (!proxima || (await proxima.count()) === 0) break;
        // goto no href em vez de click: a URL exata da próxima página fica à mão.
        const href = (await proxima.first().getAttribute('href')) ?? '';
        await abrir(pagina, new URL(href, pagina.url()).href);
      }
    } finally {
      // Contrato do PlaywrightService: quem pede a página fecha o contexto.
      await pagina.context().close();
    }
    return resultado;
  }
}
