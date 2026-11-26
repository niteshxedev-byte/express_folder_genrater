export const SUPPORTED_STACKS = ['express', 'langchain'];
export const SUPPORTED_DBS = ['none', 'mongo', 'sql', 'both'];
export const SUPPORTED_STRUCTURES = ['minimal', 'mvc', 'layered', 'modular', 'production'];
export const SUPPORTED_ORMS = ['sequelize', 'prisma', 'knex', 'typeorm'];
export const SUPPORTED_DIALECTS = ['postgres', 'mysql', 'sqlite'];
export const SUPPORTED_LANGS = ['js', 'ts'];
export const SUPPORTED_QUEUES = ['none', 'bullmq', 'rabbitmq'];
export const SUPPORTED_AIS = ['none', 'langchain'];

export const DEFAULT_OPTIONS = {
  stack: 'express',
  name: 'express-app',
  db: 'mongo',
  structure: 'layered',
  orm: 'sequelize',
  dialect: 'postgres',
  lang: 'js',
  redis: false,
  rateLimit: false,
  queue: 'none',
  ai: 'none',
  memory: true,
  server: false,
};

export const ORM_PACKAGES = {
  sequelize: {
    deps: { sequelize: '^6.37.3' },
    devDeps: { 'sequelize-cli': '^6.6.2' },
    drivers: {
      postgres: { pg: '^8.13.1', 'pg-hstore': '^2.3.4' },
      mysql: { mysql2: '^3.11.4' },
      sqlite: { sqlite3: '^5.1.7' },
    },
  },
  prisma: {
    deps: { '@prisma/client': '^5.22.0' },
    devDeps: { prisma: '^5.22.0' },
    drivers: {
      postgres: {},
      mysql: {},
      sqlite: {},
    },
  },
  knex: {
    deps: { knex: '^3.1.0' },
    devDeps: {},
    drivers: {
      postgres: { pg: '^8.13.1' },
      mysql: { mysql2: '^3.11.4' },
      sqlite: { sqlite3: '^5.1.7' },
    },
  },
  typeorm: {
    deps: { typeorm: '^0.3.20', 'reflect-metadata': '^0.2.2' },
    devDeps: {},
    drivers: {
      postgres: { pg: '^8.13.1' },
      mysql: { mysql2: '^3.11.4' },
      sqlite: { sqlite3: '^5.1.7' },
    },
  },
};

export const DIALECT_PORTS = {
  postgres: 5432,
  mysql: 3306,
  sqlite: 0,
};

export const DIALECT_PROTOCOLS = {
  postgres: 'postgresql',
  mysql: 'mysql',
  sqlite: 'file',
};
