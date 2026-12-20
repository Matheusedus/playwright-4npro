// Necessário para os decorators do Nest lerem os tipos dos construtores
// (é assim que a injeção de dependência sabe o que entregar a cada classe).
import 'reflect-metadata';
import { CommandFactory } from 'nest-commander';
import { AppModule } from './app.module';

// Ponto de entrada dos comandos de terminal: `npm run cli -- <comando>`.
// CommandFactory.run cria a app Nest, roda o comando pedido e, num finally,
// chama app.close(), que dispara os onModuleDestroy (é ali que o navegador fecha).
async function bootstrap(): Promise<void> {
  await CommandFactory.run(AppModule, {
    // Só avisos e erros: o log de inicialização do Nest poluiria a saída.
    logger: ['error', 'warn'],
  });
}

void bootstrap();
