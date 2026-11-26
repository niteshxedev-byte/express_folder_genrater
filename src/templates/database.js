/**
 * Build MongoDB connection file.
 */
export function buildMongoConfig(isTs) {
  if (isTs) {
    return `import mongoose from 'mongoose';

export async function connectMongo(): Promise<void> {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/express_app';
  await mongoose.connect(uri);
  console.log('MongoDB connected');
}
`;
  }
  return `import mongoose from 'mongoose';

async function connectMongo() {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/express_app';
  await mongoose.connect(uri);
  console.log('MongoDB connected');
}

export default connectMongo;
`;
}

/**
 * Build SQL connection file for the chosen ORM/query builder.
 */
export function buildSqlConfig(orm, dialect, isTs) {
  if (orm === 'prisma') {
    if (isTs) {
      return `import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient();

export async function connectSql(): Promise<void> {
  await prisma.$connect();
  console.log('SQL (Prisma) connected');
}
`;
    }
    return `import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function connectSql() {
  await prisma.$connect();
  console.log('SQL (Prisma) connected');
}

export { prisma, connectSql };
`;
  }

  if (orm === 'knex') {
    if (isTs) {
      return `import knex from 'knex';

export const db = knex({
  client: '${dialect === 'postgres' ? 'pg' : dialect === 'mysql' ? 'mysql2' : 'sqlite3'}',
  connection:
    '${dialect}' === 'sqlite'
      ? { filename: './dev.db' }
      : {
          host: process.env.SQL_HOST || '127.0.0.1',
          port: Number(process.env.SQL_PORT || ${dialect === 'mysql' ? 3306 : 5432}),
          user: process.env.SQL_USER || 'postgres',
          password: process.env.SQL_PASS || 'postgres',
          database: process.env.SQL_DB || 'express_app',
        },
  useNullAsDefault: ${dialect === 'sqlite'},
});

export async function connectSql(): Promise<void> {
  await db.raw('SELECT 1');
  console.log('SQL (Knex) connected');
}
`;
    }
    return `import knex from 'knex';

const db = knex({
  client: '${dialect === 'postgres' ? 'pg' : dialect === 'mysql' ? 'mysql2' : 'sqlite3'}',
  connection:
    '${dialect}' === 'sqlite'
      ? { filename: './dev.db' }
      : {
          host: process.env.SQL_HOST || '127.0.0.1',
          port: Number(process.env.SQL_PORT || ${dialect === 'mysql' ? 3306 : 5432}),
          user: process.env.SQL_USER || 'postgres',
          password: process.env.SQL_PASS || 'postgres',
          database: process.env.SQL_DB || 'express_app',
        },
  useNullAsDefault: ${dialect === 'sqlite'},
});

async function connectSql() {
  await db.raw('SELECT 1');
  console.log('SQL (Knex) connected');
}

export { db, connectSql };
`;
  }

  if (orm === 'typeorm') {
    if (isTs) {
      return `import 'reflect-metadata';
import { DataSource } from 'typeorm';

export const AppDataSource = new DataSource({
  type: '${dialect}',
  ${
    dialect === 'sqlite'
      ? "database: './dev.db',"
      : `host: process.env.SQL_HOST || '127.0.0.1',
  port: Number(process.env.SQL_PORT || ${dialect === 'mysql' ? 3306 : 5432}),
  username: process.env.SQL_USER || 'postgres',
  password: process.env.SQL_PASS || 'postgres',
  database: process.env.SQL_DB || 'express_app',`
  }
  synchronize: false,
  logging: false,
  entities: [],
});

export async function connectSql(): Promise<void> {
  await AppDataSource.initialize();
  console.log('SQL (TypeORM) connected');
}
`;
    }
    return `import 'reflect-metadata';
import { DataSource } from 'typeorm';

const AppDataSource = new DataSource({
  type: '${dialect}',
  ${
    dialect === 'sqlite'
      ? "database: './dev.db',"
      : `host: process.env.SQL_HOST || '127.0.0.1',
  port: Number(process.env.SQL_PORT || ${dialect === 'mysql' ? 3306 : 5432}),
  username: process.env.SQL_USER || 'postgres',
  password: process.env.SQL_PASS || 'postgres',
  database: process.env.SQL_DB || 'express_app',`
  }
  synchronize: false,
  logging: false,
  entities: [],
});

async function connectSql() {
  await AppDataSource.initialize();
  console.log('SQL (TypeORM) connected');
}

export { AppDataSource, connectSql };
`;
  }

  // Default: Sequelize
  const sequelizeOpts =
    dialect === 'sqlite'
      ? `{ dialect: 'sqlite', storage: './dev.db', logging: false }`
      : `{
    host: process.env.SQL_HOST || '127.0.0.1',
    port: Number(process.env.SQL_PORT || ${dialect === 'mysql' ? 3306 : 5432}),
    dialect: '${dialect}',
    logging: false,
  }`;

  if (isTs) {
    return `import { Sequelize } from 'sequelize';

export const sequelize = ${
      dialect === 'sqlite'
        ? `new Sequelize(${sequelizeOpts});`
        : `new Sequelize(
  process.env.SQL_DB || 'express_app',
  process.env.SQL_USER || 'postgres',
  process.env.SQL_PASS || 'postgres',
  ${sequelizeOpts}
);`
    }

export async function connectSql(): Promise<void> {
  await sequelize.authenticate();
  console.log('SQL (Sequelize) connected');
}
`;
  }

  return `import { Sequelize } from 'sequelize';

const sequelize = ${
    dialect === 'sqlite'
      ? `new Sequelize(${sequelizeOpts});`
      : `new Sequelize(
  process.env.SQL_DB || 'express_app',
  process.env.SQL_USER || 'postgres',
  process.env.SQL_PASS || 'postgres',
  ${sequelizeOpts}
);`
  }

async function connectSql() {
  await sequelize.authenticate();
  console.log('SQL (Sequelize) connected');
}

export { sequelize, connectSql };
`;
}

export function buildPrismaSchema(dialect) {
  const provider = dialect === 'postgres' ? 'postgresql' : dialect;
  return `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "${provider}"
  url      = env("DATABASE_URL")
}

model User {
  id        Int      @id @default(autoincrement())
  name      String
  email     String   @unique
  password  String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}
`;
}

export function buildSequelizeConfigJson(name, dialect) {
  const dbBase = name.replace(/[^a-zA-Z0-9_]/g, '_');
  const base =
    dialect === 'sqlite'
      ? { dialect: 'sqlite', storage: './dev.db' }
      : {
          username: dialect === 'mysql' ? 'root' : 'postgres',
          password: 'postgres',
          database: dbBase,
          host: '127.0.0.1',
          dialect,
        };
  return (
    JSON.stringify(
      {
        development: base,
        test: { ...base, database: dialect === 'sqlite' ? undefined : `${dbBase}_test` },
        production: { use_env_variable: 'DATABASE_URL', dialect },
      },
      null,
      2
    ) + '\n'
  );
}

export function buildKnexfile(dialect) {
  const client = dialect === 'postgres' ? 'pg' : dialect === 'mysql' ? 'mysql2' : 'sqlite3';
  return `require('dotenv').config();

module.exports = {
  development: {
    client: '${client}',
    connection:
      '${dialect}' === 'sqlite'
        ? { filename: './dev.db' }
        : {
            host: process.env.SQL_HOST || '127.0.0.1',
            database: process.env.SQL_DB || 'express_app',
            user: process.env.SQL_USER || 'postgres',
            password: process.env.SQL_PASS || 'postgres',
          },
    useNullAsDefault: ${dialect === 'sqlite'},
    migrations: { directory: './src/db/migrations' },
    seeds: { directory: './src/db/seeds' },
  },
};
`;
}
