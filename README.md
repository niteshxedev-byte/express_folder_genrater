# @niteshxe.dev/express_folder_genrater

CLI & programmatic generator for Express + Node.js APIs and LangChain.js (TypeScript) apps with **No DB**, **MongoDB**, **SQL** (Sequelize, Prisma, Knex, TypeORM), or **Both (Dual-DB)**, plus composable **Redis**, **Rate Limiting**, **BullMQ / RabbitMQ**, and **LangChain.js** support.

## Supported Options

- **Structures (`--structure`)**: `minimal` | `mvc` | `layered` | `modular` | `production`
- **Languages (`--lang`)**: `js` (ESM) | `ts` (TypeScript)
- **Databases (`--db`)**: `none` | `mongo` | `sql` | `both`
- **SQL ORM / Builder (`--orm`)**: `sequelize` | `prisma` | `knex` | `typeorm`
- **SQL Dialect (`--dialect`)**: `postgres` | `mysql` | `sqlite`
- **Redis (`--redis`)**: `ioredis` client
- **Rate Limiting (`--rate-limit`)**: `express-rate-limit` (uses `RedisStore` if Redis is enabled)
- **Message Queue (`--queue`)**: `none` | `bullmq` (implies `--redis`) | `rabbitmq`
- **AI Framework (`--ai`)**: `none` | `langchain`

## Usage

### Interactive (Vite-style arrow keys)
```bash
npx @niteshxe.dev/express_folder_genrater
```

### Non-Interactive
```bash
npx @niteshxe.dev/express_folder_genrater my-api --structure layered --lang js --db both --orm sequelize --dialect postgres --redis --rate-limit --queue bullmq --ai langchain
```

### Programmatic
```js
import { generateProject } from '@niteshxe.dev/express_folder_genrater';

await generateProject({
  name: 'my-api',
  targetDir: './my-api',
  structure: 'modular',
  lang: 'ts',
  db: 'both',
  orm: 'prisma',
  dialect: 'postgres',
  redis: true,
  rateLimit: true,
  queue: 'bullmq',
  ai: 'langchain',
});
```
