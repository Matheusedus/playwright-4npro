import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DiagnosticoCommand } from './comandos/diagnostico.command';
import { validarAmbiente } from './config/ambiente';
import { ExemplosModule } from './exemplos/exemplos.module';
import { PlaywrightModule } from './playwright/playwright.module';
import { ScraperModule } from './scraper/scraper.module';

// Módulo raiz: é o que o src/cli.ts entrega ao nest-commander.
@Module({
  imports: [
    // Lê o .env (e as variáveis do processo, que têm prioridade) e passa tudo
    // por validarAmbiente. isGlobal: o ConfigService fica disponível em todos os
    // módulos sem precisar importar o ConfigModule em cada um.
    ConfigModule.forRoot({ isGlobal: true, validate: validarAmbiente }),
    PlaywrightModule,
    ExemplosModule,
    ScraperModule,
  ],
  // Comandos do nest-commander são providers comuns: o Nest os cria e injeta
  // as dependências, e o nest-commander os registra pelo decorator @Command.
  providers: [DiagnosticoCommand],
})
export class AppModule {}
