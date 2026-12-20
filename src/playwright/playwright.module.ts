import { Module } from '@nestjs/common';
import { PlaywrightService } from './playwright.service';

// Módulo = unidade de organização do Nest. Ele declara o PlaywrightService como
// provider (o Nest cria uma instância e injeta onde for pedida) e o exporta,
// para que outros módulos que importarem o PlaywrightModule possam usá-lo.
// Uma instância só na app inteira = um navegador só.
@Module({
  providers: [PlaywrightService],
  exports: [PlaywrightService],
})
export class PlaywrightModule {}
