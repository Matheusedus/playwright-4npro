import { Module } from '@nestjs/common';
import { BancoModule } from '../banco/banco.module';
import { ColetarCommand } from '../comandos/coletar.command';
import { PlaywrightModule } from '../playwright/playwright.module';
import { ExcelService } from '../saidas/excel.service';
import { ColetaService } from './coleta.service';
import { ScraperService } from './scraper.service';

// Tudo o que a coleta usa: o scraper, as saídas, a regra (ColetaService,
// exportada para a API) e o comando da CLI.
@Module({
  imports: [PlaywrightModule, BancoModule],
  providers: [ScraperService, ExcelService, ColetaService, ColetarCommand],
  exports: [ColetaService],
})
export class ScraperModule {}
