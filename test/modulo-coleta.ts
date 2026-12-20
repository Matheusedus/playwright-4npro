import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { Ambiente, validarAmbiente } from '../src/config/ambiente';
import { PlaywrightService } from '../src/playwright/playwright.service';
import { ScraperModule } from '../src/scraper/scraper.module';
import { OpcoesRotas, RegistroRotas, servicoComRotas } from './rotas';

export interface OpcoesModuloColeta {
  rotas?: OpcoesRotas;
  registro?: RegistroRotas;
  ambiente?: Partial<Ambiente>;
}

/**
 * Monta o ScraperModule para teste, sem internet: as páginas do Playwright
 * respondem com as fixtures (test/rotas.ts). O resto é o código de verdade.
 */
export async function criarModuloColeta({ rotas = {}, registro, ambiente = {} }: OpcoesModuloColeta = {}): Promise<TestingModule> {
  return Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        validate: () => ({ ...validarAmbiente({}), TIMEOUT: 5000, ...ambiente }),
      }),
      ScraperModule,
    ],
  })
    .overrideProvider(PlaywrightService)
    .useClass(servicoComRotas(rotas, registro))
    .compile();
}

/** Guarda o que o código escreve com console.log, em vez de imprimir. */
export function capturarConsole(): { linhas: string[]; restaurar: () => void } {
  const linhas: string[] = [];
  const espiao = jest.spyOn(console, 'log').mockImplementation((linha: string) => {
    linhas.push(linha);
  });
  return { linhas, restaurar: () => espiao.mockRestore() };
}
