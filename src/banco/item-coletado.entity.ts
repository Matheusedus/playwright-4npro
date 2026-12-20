import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, Unique, UpdateDateColumn } from 'typeorm';

/**
 * Uma linha da tabela itens_coletados: um item de qualquer alvo.
 *
 * Os campos do item (título, preço...) ficam juntos na coluna `dados`, em JSON,
 * porque cada alvo tem campos diferentes e a tabela é a mesma para todos.
 *
 * Nomes de coluna em snake_case (AD-002); no TypeScript, camelCase. O `name`
 * de cada @Column liga um ao outro.
 */
@Entity('itens_coletados')
// Restrição no próprio banco: o mesmo item (hash) só existe uma vez por alvo.
// Mesmo que o código tivesse um erro, o banco recusaria a duplicata.
@Unique(['alvo', 'hash'])
export class ItemColetado {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  alvo: string;

  @Column({ name: 'url_origem' })
  urlOrigem: string;

  // simple-json: o TypeORM grava como texto JSON e devolve como objeto.
  @Column('simple-json')
  dados: Record<string, unknown>;

  @Column()
  hash: string;

  @CreateDateColumn({ name: 'criado_em' })
  criadoEm: Date;

  @UpdateDateColumn({ name: 'atualizado_em' })
  atualizadoEm: Date;
}
