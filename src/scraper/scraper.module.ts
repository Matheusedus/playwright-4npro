import { Module } from '@nestjs/common';
import { BancoModule } from '../banco/banco.module';
import { ColetarCommand } from '../comandos/coletar.command';
import { PlaywrightModule } from '../playwright/playwright.module';
import { ExcelService } from '../saidas/excel.service';
import { ScraperService } from './scraper.service';

// Tudo o que o comando coletar usa: o scraper, as saídas e o próprio comando.
@Module({
  imports: [PlaywrightModule, BancoModule],
  providers: [ScraperService, ExcelService, ColetarCommand],
})
export class ScraperModule {}
