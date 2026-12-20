import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { ApiModule } from './api/api.module';
import type { Ambiente } from './config/ambiente';

/**
 * Sobe a API: `npm run start`.
 *
 * NestFactory.create monta a app (módulos, providers, controllers) sobre o
 * Express; listen abre a porta.
 */
async function bootstrap(): Promise<void> {
  // logger: false e abortOnError: false, como na CLI: um erro de config (ex.:
  // PORT inválido) vira uma mensagem só, impressa por nós, e código 1, em vez
  // de o Nest imprimir o erro e chamar process.exit sozinho.
  const app = await NestFactory.create(ApiModule, { logger: false, abortOnError: false });
  // Depois de montada, a app volta a registrar erros e avisos (ex.: um 500).
  app.useLogger(['error', 'warn']);
  // Ctrl+C (SIGINT) ou SIGTERM: o Nest roda os hooks de encerramento (fecha o
  // Chromium e o banco) e sai. useProcessExit: sai com código 0; sem ele o Nest
  // reenviaria o sinal ao processo, que morreria "por sinal".
  app.enableShutdownHooks(['SIGINT', 'SIGTERM'], { useProcessExit: true });

  const porta = app.get<ConfigService<Ambiente, true>>(ConfigService).get('PORT', { infer: true });
  // 127.0.0.1: só esta máquina acessa a API. Sem autenticação, abrir para a
  // rede deixaria qualquer um disparar coletas.
  await app.listen(porta, '127.0.0.1');
  console.log(`API em http://localhost:${porta}`);
}

bootstrap().catch((erro: unknown) => {
  console.error(erro instanceof Error ? erro.message : String(erro));
  process.exitCode = 1;
});
