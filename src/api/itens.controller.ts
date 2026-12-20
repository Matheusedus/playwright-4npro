import { Controller, Get, Query } from '@nestjs/common';
import { BancoService } from '../banco/banco.service';
import { ItemColetado } from '../banco/item-coletado.entity';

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
  async listar(@Query('alvo') alvo: string): Promise<{ alvo: string; total: number; itens: ItemResposta[] }> {
    const { total, itens } = await this.banco.listar(alvo, 100, 0);
    return { alvo, total, itens: itens.map(paraResposta) };
  }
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
