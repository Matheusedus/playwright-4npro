import type { Config } from 'jest';

// Configuração do template oficial do Nest 12, com dois ajustes:
// - testRegex cobre os unitários (src/**/*.spec.ts) e os e2e (test/*.e2e-spec.ts)
//   numa execução só, para `npm test` rodar tudo;
// - testTimeout alto, porque os testes abrem um Chromium de verdade e os e2e
//   ainda sobem a CLI com ts-node, o que passa fácil dos 5 s padrão do Jest.
const config: Config = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testRegex: '.*\\.(spec|e2e-spec)\\.ts$',
  transform: {
    '^.+\\.(t|j)s$': 'ts-jest',
  },
  collectCoverageFrom: ['src/**/*.(t|j)s'],
  coverageDirectory: './coverage',
  testEnvironment: 'node',
  testTimeout: 60000,
};

export default config;
