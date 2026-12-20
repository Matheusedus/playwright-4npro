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
    // Sem o logger do Nest: o log de inicialização poluiria a saída, e todo erro
    // já chega ao .catch abaixo, que imprime só a mensagem (o logger do Nest
    // repetiria o mesmo erro com o stack trace inteiro).
    logger: false,
    // Por padrão (abortOnError: true) o Nest, ao falhar na criação da app,
    // registra o erro e chama process.exit(1) sozinho, e o .catch abaixo nunca
    // rodaria. Com false, o erro (ex.: .env inválido) chega até nós.
    abortOnError: false,
    // Erro lançado dentro de um comando. O padrão do nest-commander só escreve
    // o erro no stderr e o processo sai com código 0, como se tivesse dado certo.
    serviceErrorHandler: (erro: Error) => {
      console.error(erro.message);
      // exitCode, não process.exit(): o CommandFactory.run ainda vai chamar
      // app.close() (e fechar o navegador) antes de o processo terminar.
      process.exitCode = 1;
    },
  });
}

bootstrap().catch((erro: unknown) => {
  console.error(erro instanceof Error ? erro.message : String(erro));
  // exitCode em vez de process.exit(): o processo termina sozinho, depois que
  // tudo o que estava pendente (como fechar o navegador) tiver terminado.
  process.exitCode = 1;
});
