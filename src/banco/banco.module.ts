import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Ambiente } from '../config/ambiente';
import { BancoService } from './banco.service';
import { opcoesBanco } from './opcoes-banco';

@Module({
  imports: [
    // forRootAsync: a configuração depende do ConfigService, que o Nest injeta
    // na useFactory. O TypeORM fecha a conexão sozinho no app.close().
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Ambiente, true>) =>
        opcoesBanco(config.get('DB_PATH', { infer: true }), config.get('NODE_ENV', { infer: true })),
    }),
  ],
  providers: [BancoService],
  exports: [BancoService],
})
export class BancoModule {}
