import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { CONTROLLERS_API, PROVIDERS_API } from '../src/api/api.module';
import { BancoModule } from '../src/banco/banco.module';
import { Ambiente, validarAmbiente } from '../src/config/ambiente';
import { PlaywrightService } from '../src/playwright/playwright.service';
import { ScraperModule } from '../src/scraper/scraper.module';
import { OpcoesRotas, RegistroRotas, servicoComRotas } from './rotas';

export interface OpcoesModuloApi {
  rotas?: OpcoesRotas;
  registro?: RegistroRotas;
  /** Precisa trazer DB_PATH: o teste nunca usa o banco de verdade (data/). */
  ambiente: Partial<Ambiente> & { DB_PATH: string };
}

/**
 * A API de verdade (mesmos módulos e controllers do ApiModule), ouvindo numa
 * porta livre, mas com config de teste (sem ler o .env da máquina) e com o
 * Playwright respondendo pelas fixtures, sem internet.
 */
export async function criarModuloApi({ rotas = {}, registro, ambiente }: OpcoesModuloApi): Promise<{
  app: INestApplication;
  url: string;
}> {
  const modulo = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        validate: () => ({ ...validarAmbiente({}), TIMEOUT: 5000, SINAIS_PELO_NEST: true, ...ambiente }),
      }),
      ScraperModule,
      BancoModule,
    ],
    controllers: CONTROLLERS_API,
    providers: PROVIDERS_API,
  })
    .overrideProvider(PlaywrightService)
    .useClass(servicoComRotas(rotas, registro))
    .compile();

  const app = modulo.createNestApplication({ logger: false });
  // Porta 0: o sistema escolhe uma livre, e testes em paralelo não colidem.
  await app.listen(0, '127.0.0.1');
  return { app, url: await app.getUrl() };
}
