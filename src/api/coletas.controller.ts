import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Headers,
  HttpException,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import {
  AlvoDesconhecidoError,
  ColetaEmAndamentoError,
  ColetaService,
  EntradaColeta,
  EntradaInvalidaError,
  ResumoColeta,
} from '../scraper/coleta.service';

const CHAVES_ACEITAS = ['paginas', 'saida'];

/**
 * POST /coletas/:alvo com o corpo opcional { "paginas": 2, "saida": "db" }.
 *
 * Síncrono: a resposta só sai quando a coleta termina, com o resumo. É o
 * mesmo ColetaService da CLI; aqui só se traduz para HTTP.
 */
@Controller('coletas')
export class ColetasController {
  constructor(private readonly coleta: ColetaService) {}

  @Post(':alvo')
  async coletar(
    @Param('alvo') alvo: string,
    @Body() corpo: unknown,
    @Headers() cabecalhos: Record<string, string | undefined>,
  ): Promise<Record<string, unknown>> {
    const entrada = validarCorpo(corpo, cabecalhos);
    let resumo: ResumoColeta;
    try {
      resumo = await this.coleta.executar(alvo, entrada);
    } catch (erro) {
      // Cada erro de regra vira o código HTTP que o descreve. Passar um objeto
      // à exceção faz dele o corpo da resposta.
      if (erro instanceof AlvoDesconhecidoError) throw new NotFoundException({ mensagem: erro.message });
      if (erro instanceof EntradaInvalidaError) throw new BadRequestException({ mensagem: erro.message });
      // 409 Conflict: o pedido é válido, mas conflita com o estado atual.
      if (erro instanceof ColetaEmAndamentoError) throw new ConflictException({ mensagem: erro.message });
      throw erro;
    }
    const resposta = paraResposta(resumo);
    // 502 Bad Gateway: quem falhou foi algo "do outro lado" (o site ou uma
    // saída), não o pedido. O corpo mostra mesmo assim o que foi salvo.
    if (!resumo.completa) throw new HttpException(resposta, HttpStatus.BAD_GATEWAY);
    // Sem @HttpCode, o Nest responde 201 Created a um POST.
    return resposta;
  }
}

/**
 * O corpo, quando vem, tem de ser um objeto JSON só com paginas e/ou saida.
 * Sem esta checagem, {"pagnas": 50} (erro de digitação) ou um curl sem
 * Content-Type coletariam 1 página em silêncio, abrindo o navegador.
 */
function validarCorpo(corpo: unknown, cabecalhos: Record<string, string | undefined>): EntradaColeta {
  // Pelo tamanho, e não pelo corpo lido: o Express só lê JSON e urlencoded, e
  // um corpo text/plain chegaria aqui como {} e passaria por vazio.
  const temCorpo = Number(cabecalhos['content-length'] ?? 0) > 0 || cabecalhos['transfer-encoding'] !== undefined;
  if (!temCorpo) return {};

  const tipo = cabecalhos['content-type'];
  if (!(tipo ?? '').toLowerCase().startsWith('application/json')) {
    throw corpoInvalido(`Content-Type ${tipo ?? 'ausente'}`);
  }
  const ehObjeto = typeof corpo === 'object' && corpo !== null && !Array.isArray(corpo);
  if (!ehObjeto || Object.keys(corpo).some((chave) => !CHAVES_ACEITAS.includes(chave))) {
    throw corpoInvalido(JSON.stringify(corpo).slice(0, 80));
  }
  return corpo as EntradaColeta;
}

function corpoInvalido(recebido: string): BadRequestException {
  return new BadRequestException({ mensagem: mensagemCorpoInvalido(recebido) });
}

// Exportada para o CorpoJsonFilter, que responde o JSON quebrado com o mesmo texto.
export function mensagemCorpoInvalido(recebido: string): string {
  return `Corpo inválido: envie um objeto JSON com paginas e/ou saida (recebido: ${recebido})`;
}

// snake_case, como o GET /itens e as colunas do banco (AD-002).
function paraResposta(resumo: ResumoColeta): Record<string, unknown> {
  return {
    alvo: resumo.alvo,
    paginas_lidas: resumo.paginasLidas,
    itens_coletados: resumo.itensColetados,
    ...(resumo.banco && { banco: resumo.banco }),
    ...(resumo.excel && { excel: resumo.excel }),
    ...(resumo.erro && { erro: resumo.erro }),
    duracao_s: resumo.duracaoS,
  };
}
