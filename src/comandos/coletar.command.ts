import { Command, CommandRunner, Option } from 'nest-commander';
import { ALVOS } from '../scraper/alvos';
import { ColetaService, ResumoColeta } from '../scraper/coleta.service';

interface OpcoesColetar {
  saida?: string;
  paginas?: string;
}

/**
 * `npm run cli -- coletar <alvo> [--saida=excel|db|ambos] [--paginas=N]`
 *
 * O comando só traduz o terminal: entrega as opções ao ColetaService (onde
 * fica a regra, a mesma da API) e imprime o resumo em texto.
 */
@Command({
  name: 'coletar',
  arguments: '<alvo>',
  description: `Coleta um alvo (${Object.keys(ALVOS).join(', ')}) e salva em Excel e/ou SQLite`,
})
export class ColetarCommand extends CommandRunner {
  constructor(private readonly coleta: ColetaService) {
    super();
  }

  async run([nomeAlvo]: string[], opcoes: OpcoesColetar = {}): Promise<void> {
    const resumo = await this.coleta.executar(nomeAlvo, { paginas: opcoes.paginas, saida: opcoes.saida });
    for (const linha of linhasDoResumo(resumo)) console.log(linha);

    // O resumo sai antes: mesmo falhando, a pessoa vê o que foi salvo. O throw
    // faz o serviceErrorHandler do cli.ts sair com código 1, então um script
    // ou um CI que rode a coleta percebe que algo deu errado.
    if (!resumo.completa) throw new Error(`Coleta incompleta: ${motivos(resumo).join('; ')}`);
  }

  // O nest-commander chama o método do @Option com o texto da opção; aqui ele
  // é devolvido cru, e a validação fica no ColetaService, num lugar só.
  @Option({ flags: '--saida <saida>', description: 'excel, db ou ambos (padrão: SAIDA do .env)' })
  lerSaida(valor: string): string {
    return valor;
  }

  @Option({ flags: '--paginas <n>', description: 'quantas páginas coletar (padrão: 1)' })
  lerPaginas(valor: string): string {
    return valor;
  }
}

function linhasDoResumo(resumo: ResumoColeta): string[] {
  const linhas = [
    'Resumo da coleta',
    `  Alvo: ${resumo.alvo}`,
    `  Páginas lidas: ${resumo.paginasLidas}`,
    `  Itens coletados: ${resumo.itensColetados}`,
  ];
  if (resumo.excel) {
    linhas.push('falhou' in resumo.excel ? `  Excel: falhou - ${resumo.excel.falhou}` : `  Excel: ${resumo.excel.caminho}`);
  }
  if (resumo.banco) {
    if ('falhou' in resumo.banco) {
      linhas.push(`  Banco: falhou - ${resumo.banco.falhou}`);
    } else {
      const { novos, atualizados, ignorados, caminho } = resumo.banco;
      // Os ignorados só aparecem quando há algum, para não poluir o caso comum.
      const semChave = ignorados > 0 ? `, ${ignorados} ignorados (sem ${ALVOS[resumo.alvo].campoChave})` : '';
      linhas.push(`  Banco: ${novos} novos, ${atualizados} atualizados${semChave} (${caminho})`);
    }
  }
  if (resumo.erro) linhas.push(`  Erro na coleta: ${resumo.erro.url}: ${resumo.erro.mensagem}`);
  linhas.push(`  Duração: ${resumo.duracaoS.toFixed(1)} s`);
  return linhas;
}

function motivos(resumo: ResumoColeta): string[] {
  const lista: string[] = [];
  if (resumo.erro) lista.push('a coleta parou antes do fim');
  if (resumo.excel && 'falhou' in resumo.excel) lista.push('Excel falhou');
  if (resumo.banco && 'falhou' in resumo.banco) lista.push('Banco falhou');
  return lista;
}
