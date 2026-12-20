import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { Ambiente, validarAmbiente } from '../src/config/ambiente';
import { ExemplosModule } from '../src/exemplos/exemplos.module';
import { PlaywrightService } from '../src/playwright/playwright.service';
import { OpcoesRotas, RegistroRotas, servicoComRotas } from './rotas';

/**
 * Monta o ExemplosModule para teste, sem internet.
 *
 * overrideProvider troca o PlaywrightService real pela subclasse cujas páginas
 * respondem com as fixtures. O resto (exemplos, comando) é o código de verdade.
 */
export async function criarModuloExemplos(
  opcoes: OpcoesRotas = {},
  registro?: RegistroRotas,
  ambiente: Partial<Ambiente> = {},
): Promise<TestingModule> {
  return Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        // TIMEOUT curto: um teste de falha não espera os 30 s padrão.
        validate: () => ({ ...validarAmbiente({}), TIMEOUT: 5000, ...ambiente }),
      }),
      ExemplosModule,
    ],
  })
    .overrideProvider(PlaywrightService)
    .useClass(servicoComRotas(opcoes, registro))
    .compile();
}

/** Uma Saida que guarda as linhas, para o teste conferir o que foi impresso. */
export function capturarSaida(): { linhas: string[]; saida: (linha: string) => void } {
  const linhas: string[] = [];
  return { linhas, saida: (linha) => linhas.push(linha) };
}
