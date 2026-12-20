import { createHash } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, In, type QueryDeepPartialEntity } from 'typeorm';
import { Ambiente } from '../config/ambiente';
import { Alvo } from '../scraper/alvo';
import { ItemExtraido } from '../scraper/scraper.service';
import { ItemColetado } from './item-coletado.entity';

export interface ResultadoBanco {
  novos: number;
  atualizados: number;
  /** Itens sem o campo-chave: sem chave não há como saber se já existem. */
  ignorados: number;
}

/** Grava os itens coletados no SQLite, sem duplicar. */
@Injectable()
export class BancoService {
  private conexao?: Promise<void>;

  constructor(
    private readonly dataSource: DataSource,
    private readonly config: ConfigService<Ambiente, true>,
  ) {}

  async salvar(alvo: Alvo, itens: ItemExtraido[]): Promise<ResultadoBanco> {
    await this.conectar();

    // Um Map por hash: o mesmo item duas vezes no lote fica só com o último
    // (o SQLite recusa atualizar a mesma linha duas vezes num comando só).
    const porHash = new Map<string, QueryDeepPartialEntity<ItemColetado> & { hash: string }>();
    let ignorados = 0;
    const agora = new Date();
    for (const item of itens) {
      // A chave vira texto para o hash; um valor que não é texto vira JSON.
      const valor = item.dados[alvo.campoChave];
      const chave = typeof valor === 'string' ? valor : valor == null ? '' : JSON.stringify(valor);
      if (chave === '') {
        ignorados++;
        continue;
      }
      const hash = hashDaChave(chave);
      porHash.set(hash, {
        alvo: alvo.nome,
        urlOrigem: item.urlOrigem,
        // O tipo do upsert não aceita um objeto genérico; dados é JSON comum.
        dados: item.dados as QueryDeepPartialEntity<Record<string, unknown>>,
        hash,
        // Explícito porque, no TypeORM 1.1.4, o upsert não atualiza sozinho
        // o @UpdateDateColumn quando a linha já existe.
        atualizadoEm: agora,
      });
    }
    const linhas = [...porHash.values()];

    // Transação: a contagem dos que já existiam e a gravação veem o mesmo estado.
    return this.dataSource.transaction(async (gerenciador) => {
      const repositorio = gerenciador.getRepository(ItemColetado);
      const existentes = await repositorio.count({
        where: { alvo: alvo.nome, hash: In(linhas.map((linha) => linha.hash)) },
      });
      // Upsert = INSERT ... ON CONFLICT (alvo, hash) DO UPDATE: cria o que é
      // novo e atualiza o que já existe, num comando só.
      // Query builder em vez de repositorio.upsert: depois do upsert o TypeORM
      // relê as linhas pelo último id inserido do SQLite; quando todas já
      // existiam, num processo novo esse id é 0 e ele lança "entity id is not
      // set". updateEntity(false) pula essa releitura (não usamos o retorno).
      await repositorio
        .createQueryBuilder()
        .insert()
        .values(linhas)
        .orUpdate(['url_origem', 'dados', 'atualizado_em'], ['alvo', 'hash'])
        .updateEntity(false)
        .execute();
      return { novos: linhas.length - existentes, atualizados: existentes, ignorados };
    });
  }

  /**
   * Itens de um alvo, em ordem de id, numa janela de `limite` itens a partir
   * de `offset`. `total` conta todos os itens do alvo, não só os da janela.
   */
  async listar(alvo: string, limite: number, offset: number): Promise<{ total: number; itens: ItemColetado[] }> {
    await this.conectar();
    // O where por alvo é o que garante que um alvo nunca vê itens de outro.
    const [itens, total] = await this.dataSource.getRepository(ItemColetado).findAndCount({
      where: { alvo },
      order: { id: 'ASC' },
      take: limite,
      skip: offset,
    });
    return { total, itens };
  }

  /**
   * Conecta no primeiro uso (manualInitialization em opcoesBanco).
   *
   * Na API dois pedidos podem chegar antes de a conexão abrir. Chamar
   * initialize() duas vezes dá erro ("already connected"), e isInitialized
   * fica true antes de o synchronize criar a tabela. Por isso a promessa é
   * guardada e todos esperam a mesma; se falhar, é descartada para o próximo
   * pedido tentar de novo.
   */
  private conectar(): Promise<void> {
    this.conexao ??= this.abrirConexao().catch((erro: unknown) => {
      this.conexao = undefined;
      throw erro;
    });
    return this.conexao;
  }

  private async abrirConexao(): Promise<void> {
    if (this.dataSource.isInitialized) return;
    const dbPath = this.config.get('DB_PATH', { infer: true });
    if (dbPath !== ':memory:') await mkdir(dirname(dbPath), { recursive: true });
    await this.dataSource.initialize();
  }
}

/** SHA-256 em hex do valor do campo-chave (para livros, o link). */
export function hashDaChave(chave: string): string {
  return createHash('sha256').update(chave).digest('hex');
}
