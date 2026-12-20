import { ConfigService } from '@nestjs/config';
import { BancoService } from '../banco/banco.service';
import { Command, CommandRunner, Option } from 'nest-commander';
import { Ambiente } from '../config/ambiente';
import { primeiraLinha } from '../exemplos/exemplo';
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
    // Validações antes de abrir o navegador: entrada errada falha na hora.
    // Object.hasOwn e não ALVOS[nome]: "toString" não é um alvo.
    if (!Object.hasOwn(ALVOS, nomeAlvo)) {
      throw new Error(`Alvo desconhecido: "${nomeAlvo}". Alvos disponíveis: ${Object.keys(ALVOS).join(', ')}`);
    }
    const alvo = ALVOS[nomeAlvo];
    const paginas = validarPaginas(opcoes.paginas, alvo.maxPaginas);
    // --saida vence o .env: a opção da linha de comando é a escolha mais recente.
    const saida = validarSaida(opcoes.saida ?? this.config.get('SAIDA', { infer: true }));

    const resultado = await this.scraper.coletar(alvo, paginas);

    const resumo = [
      'Resumo da coleta',
      `  Alvo: ${alvo.nome}`,
      `  Páginas lidas: ${resultado.paginasLidas}`,
      `  Itens coletados: ${resultado.itens.length}`,
    ];
    const falhas: string[] = [];
    // Cada saída no seu try/catch: o Excel falhar não impede o banco, e vice-versa.
    if (saida === 'excel' || saida === 'ambos') {
      try {
        resumo.push(`  Excel: ${await this.excel.salvar(alvo, resultado.itens)}`);
      } catch (erro) {
        resumo.push(`  Excel: falhou - ${primeiraLinha(erro)}`);
        falhas.push('Excel falhou');
      }
    }
    if (saida === 'db' || saida === 'ambos') {
      try {
        const { novos, atualizados, ignorados } = await this.banco.salvar(alvo, resultado.itens);
        // Os ignorados só aparecem quando há algum, para não poluir o caso comum.
        const semChave = ignorados > 0 ? `, ${ignorados} ignorados (sem ${alvo.campoChave})` : '';
        resumo.push(
          `  Banco: ${novos} novos, ${atualizados} atualizados${semChave} (${this.config.get('DB_PATH', { infer: true })})`,
        );
      } catch (erro) {
        resumo.push(`  Banco: falhou - ${primeiraLinha(erro)}`);
        falhas.push('Banco falhou');
      }
    }
    if (resultado.erro) {
      resumo.push(`  Erro na coleta: ${resultado.erro.url}: ${resultado.erro.mensagem}`);
      falhas.unshift('a coleta parou antes do fim');
    }
    resumo.push(`  Duração: ${((Date.now() - inicio) / 1000).toFixed(1)} s`);
    for (const linha of resumo) console.log(linha);

    // O resumo sai antes: mesmo falhando, a pessoa vê o que foi salvo. O throw
    // faz o serviceErrorHandler do cli.ts sair com código 1, então um script
    // ou um CI que rode a coleta percebe que algo deu errado.
    if (falhas.length > 0) throw new Error(`Coleta incompleta: ${falhas.join('; ')}`);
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

const SAIDAS = ['excel', 'db', 'ambos'] as const;

function validarSaida(valor: string): Ambiente['SAIDA'] {
  if (!(SAIDAS as readonly string[]).includes(valor)) {
    throw new Error(`--saida inválida: "${valor}" (use excel, db ou ambos)`);
  }
  return valor as Ambiente['SAIDA'];
}
