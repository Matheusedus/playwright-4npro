import { ConfigService } from '@nestjs/config';
import { Command, CommandRunner } from 'nest-commander';
import { Ambiente } from '../config/ambiente';
import { PlaywrightService } from '../playwright/playwright.service';

/**
 * `npm run cli -- diagnostico`
 *
 * Teste de fumaça da base: passa pela cadeia inteira (CLI → injeção de
 * dependência → config → PlaywrightService → Chromium) e mostra o resultado.
 * É o primeiro comando a rodar num PC novo: se faltar o Chromium ou o .env
 * estiver errado, o problema aparece aqui.
 */
@Command({
  name: 'diagnostico',
  description: 'Mostra a configuração em uso e a versão do Chromium',
})
export class DiagnosticoCommand extends CommandRunner {
  // O Nest injeta as dependências pelo construtor: o comando não cria o
  // ConfigService nem o PlaywrightService, só declara que precisa deles.
  constructor(
    private readonly config: ConfigService<Ambiente, true>,
    private readonly playwright: PlaywrightService,
  ) {
    super();
  }

  async run(): Promise<void> {
    for (const nome of ['HEADLESS', 'SLOW_MO', 'TIMEOUT', 'SAIDA', 'DB_PATH'] as const) {
      console.log(`${nome}: ${this.config.get(nome, { infer: true })}`);
    }

    const pagina = await this.playwright.novaPagina();
    try {
      // page → context → browser: sobe a hierarquia até o processo do Chromium.
      console.log(`Chromium: ${pagina.context().browser()?.version()}`);
    } finally {
      // Contrato do PlaywrightService: quem pede a página fecha o contexto.
      await pagina.context().close();
    }
  }
}
