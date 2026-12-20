import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BancoService } from '../banco/banco.service';
import { Ambiente } from '../config/ambiente';
import { primeiraLinha } from '../exemplos/exemplo';
import { ExcelService } from '../saidas/excel.service';
import { Alvo } from './alvo';
import { ALVOS } from './alvos';
import { ScraperService } from './scraper.service';

/** O que a coleta pede: os mesmos campos na CLI (--paginas/--saida) e na API (corpo). */
export interface EntradaColeta {
  paginas?: unknown;
  saida?: unknown;
}

export type ResultadoSaida<T> = T | { falhou: string };

export interface ResumoColeta {
  alvo: string;
  paginasLidas: number;
  itensColetados: number;
  /** Presente quando a saída inclui o banco. */
  banco?: ResultadoSaida<{ novos: number; atualizados: number; ignorados: number; caminho: string }>;
  /** Presente quando a saída inclui o Excel. */
  excel?: ResultadoSaida<{ caminho: string }>;
  /** Presente quando a coleta parou antes do fim. */
  erro?: { url: string; mensagem: string };
  duracaoS: number;
  /** false quando a coleta parou ou alguma saída falhou. */
  completa: boolean;
}

// Erros com classe própria: a CLI só mostra a mensagem, e a API escolhe o
// código HTTP pela classe (400, 404) sem comparar textos.
export class AlvoDesconhecidoError extends Error {}
export class EntradaInvalidaError extends Error {}
export class ColetaEmAndamentoError extends Error {}

/**
 * A regra do "coletar": validar, coletar, gravar em cada saída e resumir.
 *
 * Fica aqui, e não no comando, porque dois pontos de entrada a usam: a CLI
 * (ColetarCommand, que imprime o resumo em texto) e a API (ColetasController,
 * que devolve o resumo em JSON). Os dois dão os mesmos números e mensagens.
 */
@Injectable()
export class ColetaService {
  /**
   * Alvos com coleta rodando agora. Duas coletas do mesmo alvo ao mesmo tempo
   * gravariam os mesmos itens em paralelo e pesariam no site em dobro.
   * Vale para este processo: CLI e API juntas não se enxergam (o UNIQUE do
   * banco continua impedindo duplicata).
   */
  private readonly emAndamento = new Set<string>();

  constructor(
    private readonly config: ConfigService<Ambiente, true>,
    private readonly scraper: ScraperService,
    private readonly excel: ExcelService,
    private readonly banco: BancoService,
  ) {}

  async executar(nomeAlvo: string, entrada: EntradaColeta = {}): Promise<ResumoColeta> {
    const inicio = Date.now();
    // Validações antes de abrir o navegador: entrada errada falha na hora.
    // Object.hasOwn e não ALVOS[nome]: "toString" não é um alvo.
    if (!Object.hasOwn(ALVOS, nomeAlvo)) {
      throw new AlvoDesconhecidoError(
        `Alvo desconhecido: "${nomeAlvo}". Alvos disponíveis: ${Object.keys(ALVOS).join(', ')}`,
      );
    }
    const alvo = ALVOS[nomeAlvo];
    // Sem paginas, 1 página: gentil com o site.
    const paginas = validarPaginas(comoTexto(entrada.paginas) ?? '1', alvo.maxPaginas);
    // A saída pedida vence o .env: é a escolha mais recente.
    const saida = validarSaida(comoTexto(entrada.saida) ?? this.config.get('SAIDA', { infer: true }));

    // Conferir e marcar sem await entre os dois: dois pedidos nunca passam juntos.
    if (this.emAndamento.has(alvo.nome)) {
      throw new ColetaEmAndamentoError(`Já existe uma coleta de ${alvo.nome} em andamento`);
    }
    this.emAndamento.add(alvo.nome);
    try {
      return await this.coletarESalvar(alvo, paginas, saida, inicio);
    } finally {
      // Com sucesso ou falha, o alvo fica livre para a próxima coleta.
      this.emAndamento.delete(alvo.nome);
    }
  }

  private async coletarESalvar(alvo: Alvo, paginas: number, saida: Ambiente['SAIDA'], inicio: number): Promise<ResumoColeta> {
    const resultado = await this.scraper.coletar(alvo, paginas);
    const resumo: ResumoColeta = {
      alvo: alvo.nome,
      paginasLidas: resultado.paginasLidas,
      itensColetados: resultado.itens.length,
      duracaoS: 0,
      completa: resultado.erro === undefined,
    };

    // Cada saída no seu try/catch: o Excel falhar não impede o banco, e vice-versa.
    if (saida === 'excel' || saida === 'ambos') {
      try {
        resumo.excel = { caminho: await this.excel.salvar(alvo, resultado.itens) };
      } catch (erro) {
        resumo.excel = { falhou: primeiraLinha(erro) };
        resumo.completa = false;
      }
    }
    if (saida === 'db' || saida === 'ambos') {
      try {
        const gravados = await this.banco.salvar(alvo, resultado.itens);
        resumo.banco = { ...gravados, caminho: this.config.get('DB_PATH', { infer: true }) };
      } catch (erro) {
        resumo.banco = { falhou: primeiraLinha(erro) };
        resumo.completa = false;
      }
    }
    if (resultado.erro) resumo.erro = resultado.erro;
    // Uma casa decimal: "3.2 s" é o que interessa a quem lê.
    resumo.duracaoS = Math.round((Date.now() - inicio) / 100) / 10;
    return resumo;
  }
}

/**
 * A CLI entrega texto; o JSON da API pode trazer número, null, objeto...
 * Número vira o seu texto ("2"); o resto vira JSON, que a validação recusa
 * com o valor recebido na mensagem.
 */
function comoTexto(valor: unknown): string | undefined {
  if (valor === undefined) return undefined;
  if (typeof valor === 'string') return valor;
  if (typeof valor === 'number') return String(valor);
  return JSON.stringify(valor);
}

function validarPaginas(texto: string, maximo: number): number {
  // Só dígitos: recusa "1.5", "-2", "abc" e "" (Number("") seria 0 e "1e1" seria 10).
  const paginas = /^\d+$/.test(texto) ? Number(texto) : NaN;
  if (!(paginas >= 1 && paginas <= maximo)) {
    throw new EntradaInvalidaError(`--paginas inválido: "${texto}" (use um inteiro de 1 a ${maximo})`);
  }
  return paginas;
}

const SAIDAS = ['excel', 'db', 'ambos'] as const;

function validarSaida(valor: string): Ambiente['SAIDA'] {
  if (!(SAIDAS as readonly string[]).includes(valor)) {
    throw new EntradaInvalidaError(`--saida inválida: "${valor}" (use excel, db ou ambos)`);
  }
  return valor as Ambiente['SAIDA'];
}
