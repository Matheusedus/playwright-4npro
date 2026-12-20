import { BadRequestException, Controller, Get, NotFoundException, Query } from '@nestjs/common';
import { BancoService } from '../banco/banco.service';
import { ItemColetado } from '../banco/item-coletado.entity';
import { ALVOS } from '../scraper/alvos';

/** Um item como a API o mostra: os nomes das colunas do banco (AD-002), sem o hash. */
export interface ItemResposta {
  id: number;
  alvo: string;
  url_origem: string;
  dados: Record<string, unknown>;
  criado_em: string;
  atualizado_em: string;
}

/**
 * GET /itens?alvo=livros
 *
 * Um controller só traduz HTTP para chamadas de serviço e o resultado de volta
 * para JSON. A regra (consultar o banco) fica no BancoService, o mesmo que a
 * CLI usa para gravar.
 */
@Controller('itens')
export class ItensController {
  constructor(private readonly banco: BancoService) {}

  @Get()
  async listar(
    @Query('alvo') alvo: unknown,
    @Query('limite') limite: unknown,
    @Query('offset') offset: unknown,
  ): Promise<{ alvo: string; total: number; itens: ItemResposta[] }> {
    const disponiveis = Object.keys(ALVOS).join(', ');
    // ?alvo=a&alvo=b chega como array: não é um alvo, é tratado como ausente.
    if (typeof alvo !== 'string' || alvo.trim() === '') {
      // Passar um objeto à exceção faz dele o corpo da resposta, inteiro.
      throw new BadRequestException({ mensagem: `Informe ?alvo=. Alvos disponíveis: ${disponiveis}` });
    }
    // Object.hasOwn e não ALVOS[alvo]: "toString" não é um alvo.
    if (!Object.hasOwn(ALVOS, alvo)) {
      throw new NotFoundException({ mensagem: `Alvo desconhecido: "${alvo}". Alvos disponíveis: ${disponiveis}` });
    }
    // Paginação: sem limite, a resposta de um alvo com 1000 itens seria enorme.
    const quantos = inteiro(limite, 100, 1, 1000, 'limite', 'use um inteiro de 1 a 1000');
    const aPartirDe = inteiro(offset, 0, 0, Number.MAX_SAFE_INTEGER, 'offset', 'use um inteiro maior ou igual a 0');

    const { total, itens } = await this.banco.listar(alvo, quantos, aPartirDe);
    return { alvo, total, itens: itens.map(paraResposta) };
  }
}

/**
 * Lê um parâmetro inteiro da query. Ausente → padrão; texto que não seja só
 * dígitos ou fora dos limites → 400 com o valor recebido e o que é aceito.
 */
function inteiro(valor: unknown, padrao: number, minimo: number, maximo: number, nome: string, aceito: string): number {
  if (valor === undefined) return padrao;
  const texto = typeof valor === 'string' ? valor : JSON.stringify(valor);
  const numero = /^\d+$/.test(texto) ? Number(texto) : NaN;
  if (!(numero >= minimo && numero <= maximo)) {
    throw new BadRequestException({ mensagem: `${nome} inválido: "${texto}" (${aceito})` });
  }
  return numero;
}

// O hash fica de fora: é um detalhe interno de como o banco evita duplicatas.
function paraResposta(item: ItemColetado): ItemResposta {
  return {
    id: item.id,
    alvo: item.alvo,
    url_origem: item.urlOrigem,
    dados: item.dados,
    // ISO 8601 (2026-12-20T10:15:00.000Z): o formato de data que qualquer
    // linguagem lê, sempre em UTC.
    criado_em: item.criadoEm.toISOString(),
    atualizado_em: item.atualizadoEm.toISOString(),
  };
}
