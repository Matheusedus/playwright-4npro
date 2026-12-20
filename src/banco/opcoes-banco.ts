import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { ItemColetado } from './item-coletado.entity';

/**
 * Configuração do TypeORM. Função pura para ser testada sem banco.
 */
export function opcoesBanco(dbPath: string, nodeEnv: string | undefined): TypeOrmModuleOptions {
  return {
    type: 'better-sqlite3',
    database: dbPath,
    entities: [ItemColetado],
    // synchronize cria e altera as tabelas a partir das entidades. Prático em
    // desenvolvimento, perigoso em produção: renomear um campo apaga a coluna e
    // os dados dela. Em produção o esquema muda só por migration.
    synchronize: nodeEnv !== 'production',
    // Não conectar ao iniciar a app. O padrão conecta já na inicialização (e
    // tenta 10 vezes, 3 s entre elas): um banco com problema derrubaria até a
    // coleta com --saida=excel. Quem conecta é o BancoService, quando grava.
    manualInitialization: true,
  };
}
