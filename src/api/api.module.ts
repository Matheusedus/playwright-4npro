import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import { BancoModule } from '../banco/banco.module';
import { validarAmbiente } from '../config/ambiente';
import { ScraperModule } from '../scraper/scraper.module';
import { ColetasController } from './coletas.controller';
import { CorpoJsonFilter } from './corpo-json.filter';
import { ItensController } from './itens.controller';

/**
 * Módulo raiz do servidor HTTP (src/main.ts). O da CLI é o AppModule.
 *
 * Os dois são pontos de entrada diferentes sobre os mesmos módulos de regra
 * (ScraperModule, BancoModule): é a vantagem de separar a regra de quem a chama.
 */
// Exportado para os testes montarem a mesma API com config e navegador de teste.
export const CONTROLLERS_API = [ItensController, ColetasController];
// APP_FILTER registra o filtro como global, mas pela injeção de dependências
// do módulo (e não por app.useGlobalFilters no main.ts): assim os testes, que
// montam o módulo sem o main.ts, ganham o mesmo filtro.
export const PROVIDERS_API = [{ provide: APP_FILTER, useClass: CorpoJsonFilter }];

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // A mesma validação da CLI, mais a marca de que aqui o Nest trata os sinais.
      validate: (env) => ({ ...validarAmbiente(env), SINAIS_PELO_NEST: true }),
    }),
    ScraperModule,
    BancoModule,
  ],
  controllers: CONTROLLERS_API,
  providers: PROVIDERS_API,
})
export class ApiModule {}
