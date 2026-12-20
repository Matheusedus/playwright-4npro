import { ArgumentsHost, BadRequestException, Catch } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { mensagemCorpoInvalido } from './coletas.controller';

// Só o que o filtro usa do pedido e da resposta do Express (o projeto não
// instala @types/express só por isso).
interface Pedido {
  path: string;
}
interface Resposta {
  status(codigo: number): { json(corpo: unknown): void };
}

/**
 * Um JSON quebrado ({, null, "abc") nem chega ao controller: o Express
 * recusa ao ler o corpo, e o Nest responde no formato dele
 * ({ message, statusCode }). Este filtro devolve o nosso formato
 * ({ mensagem: "Corpo inválido: ..." }), o mesmo do resto do API-19.
 *
 * Tem de ser global (APP_FILTER): um filtro no controller (@UseFilters) não
 * vê erros que acontecem antes da rota, na leitura do corpo.
 */
@Catch(BadRequestException)
export class CorpoJsonFilter extends BaseExceptionFilter {
  catch(excecao: BadRequestException, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const pedido = http.getRequest<Pedido>();
    const causa = excecao.cause;
    // O body-parser marca o erro de leitura com um SyntaxError que guarda o
    // corpo cru em "body". Qualquer outro 400 segue o caminho normal do Nest.
    const ehJsonQuebrado = causa instanceof SyntaxError && typeof (causa as { body?: unknown }).body === 'string';
    if (!ehJsonQuebrado || !pedido.path.startsWith('/coletas/')) {
      super.catch(excecao, host);
      return;
    }
    const corpoCru = (causa as SyntaxError & { body: string }).body;
    http
      .getResponse<Resposta>()
      .status(400)
      .json({ mensagem: mensagemCorpoInvalido(corpoCru.slice(0, 80)) });
  }
}
