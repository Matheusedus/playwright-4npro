import { Command, CommandRunner } from 'nest-commander';
import { ClicarPaginarExemplo } from './clicar-paginar.exemplo';
import { ConteudoJsExemplo } from './conteudo-js.exemplo';
import { Exemplo, NOMES_EXEMPLOS } from './exemplo';
import { LerTextosExemplo } from './ler-textos.exemplo';
import { LoginExemplo } from './login.exemplo';
import { NavegarExemplo } from './navegar.exemplo';

/**
 * `npm run cli -- exemplo <nome>`
 *
 * Um comando só, com o nome do exemplo como argumento. Os exemplos chegam por
 * injeção de dependência: o comando não sabe como cada um é criado.
 */
@Command({
  name: 'exemplo',
  arguments: '[nome]',
  description: `Roda um exemplo didático: ${NOMES_EXEMPLOS.join(', ')}`,
})
export class ExemploCommand extends CommandRunner {
  private readonly exemplos: Map<string, Exemplo>;

  constructor(
    navegar: NavegarExemplo,
    lerTextos: LerTextosExemplo,
    clicarPaginar: ClicarPaginarExemplo,
    login: LoginExemplo,
    conteudoJs: ConteudoJsExemplo,
  ) {
    super();
    this.exemplos = new Map([navegar, lerTextos, clicarPaginar, login, conteudoJs].map((exemplo) => [exemplo.nome, exemplo]));
  }

  async run([nome]: string[]): Promise<void> {
    const exemplo = nome === undefined ? undefined : this.exemplos.get(nome);
    if (!exemplo) {
      const inicio = nome === undefined ? 'Informe o exemplo.' : `Exemplo desconhecido: "${nome}".`;
      // Erro lançado vira mensagem no stderr e código de saída 1 (src/cli.ts).
      throw new Error(`${inicio} Use um destes: ${NOMES_EXEMPLOS.join(', ')}`);
    }

    await exemplo.executar((linha) => console.log(linha));
    console.log(`Conceito: ${exemplo.conceito}`);
  }
}
