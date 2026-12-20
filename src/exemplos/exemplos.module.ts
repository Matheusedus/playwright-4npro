import { Module } from '@nestjs/common';
import { PlaywrightModule } from '../playwright/playwright.module';
import { buscarHtmlProvider } from './buscar-html';
import { ClicarPaginarExemplo } from './clicar-paginar.exemplo';
import { ConteudoJsExemplo } from './conteudo-js.exemplo';
import { ExemploCommand } from './exemplo.command';
import { LerTextosExemplo } from './ler-textos.exemplo';
import { LoginExemplo } from './login.exemplo';
import { NavegarExemplo } from './navegar.exemplo';

// Agrupa os exemplos e o comando que os roda. Importa o PlaywrightModule para
// poder injetar o PlaywrightService (que esse módulo exporta).
@Module({
  imports: [PlaywrightModule],
  providers: [
    ExemploCommand,
    NavegarExemplo,
    LerTextosExemplo,
    ClicarPaginarExemplo,
    LoginExemplo,
    ConteudoJsExemplo,
    buscarHtmlProvider,
  ],
})
export class ExemplosModule {}
