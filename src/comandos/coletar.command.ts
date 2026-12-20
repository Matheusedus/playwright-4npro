import { ConfigService } from '@nestjs/config';
import { BancoService } from '../banco/banco.service';
import { Command, CommandRunner, Option } from 'nest-commander';
import { Ambiente } from '../config/ambiente';
import { ExcelService } from '../saidas/excel.service';
import { ALVOS } from '../scraper/alvos';
import { ScraperService } from '../scraper/scraper.service';

interface OpcoesColetar {
  saida?: string;
  paginas?: string;
}

/**
 * `npm run cli -- coletar <alvo> [--saida=excel|db|ambos] [--paginas=N]`
 */
@Command({
  name: 'coletar',
  arguments: '<alvo>',
  description: `Coleta um alvo (${Object.keys(ALVOS).join(', ')}) e salva em Excel e/ou SQLite`,
})
export class ColetarCommand extends CommandRunner {
  constructor(
    private readonly config: ConfigService<Ambiente, true>,
    private readonly scraper: ScraperService,
    private readonly excel: ExcelService,
    private readonly banco: BancoService,
  ) {
    super();
  }

  async run([nomeAlvo]: string[], opcoes: OpcoesColetar = {}): Promise<void> {
    const inicio = Date.now();
    const alvo = ALVOS[nomeAlvo];
    // Validações antes de abrir o navegador: entrada errada falha na hora.
    const paginas = validarPaginas(opcoes.paginas, alvo.maxPaginas);
    const saida = opcoes.saida ?? this.config.get('SAIDA', { infer: true });

    const resultado = await this.scraper.coletar(alvo, paginas);

    const resumo = [
      'Resumo da coleta',
      `  Alvo: ${alvo.nome}`,
      `  Páginas lidas: ${resultado.paginasLidas}`,
      `  Itens coletados: ${resultado.itens.length}`,
    ];
    if (saida === 'excel' || saida === 'ambos') {
      resumo.push(`  Excel: ${await this.excel.salvar(alvo, resultado.itens)}`);
    }
    if (saida === 'db' || saida === 'ambos') {
      const { novos, atualizados } = await this.banco.salvar(alvo, resultado.itens);
      resumo.push(`  Banco: ${novos} novos, ${atualizados} atualizados (${this.config.get('DB_PATH', { infer: true })})`);
    }
    resumo.push(`  Duração: ${((Date.now() - inicio) / 1000).toFixed(1)} s`);
    for (const linha of resumo) console.log(linha);
  }

  // O nest-commander chama o método do @Option com o texto da opção; aqui ele
  // é devolvido cru, e a validação fica no run, num lugar só.
  @Option({ flags: '--saida <saida>', description: 'excel, db ou ambos (padrão: SAIDA do .env)' })
  lerSaida(valor: string): string {
    return valor;
  }

  @Option({ flags: '--paginas <n>', description: 'quantas páginas coletar (padrão: 1)' })
  lerPaginas(valor: string): string {
    return valor;
  }
}

/** Sem --paginas, coleta 1 página: gentil com o site. */
function validarPaginas(valor: string | undefined, maximo: number): number {
  const texto = valor ?? '1';
  // Só dígitos: recusa "1.5", "-2", "abc" e "" (Number("") seria 0 e "1e1" seria 10).
  const paginas = /^\d+$/.test(texto) ? Number(texto) : NaN;
  if (!(paginas >= 1 && paginas <= maximo)) {
    throw new Error(`--paginas inválido: "${texto}" (use um inteiro de 1 a ${maximo})`);
  }
  return paginas;
}
