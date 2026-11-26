#!/usr/bin/env node
import { parseArgs } from 'node:util';
import path from 'node:path';
import {
  DEFAULT_OPTIONS,
  SUPPORTED_AIS,
  SUPPORTED_DBS,
  SUPPORTED_DIALECTS,
  SUPPORTED_LANGS,
  SUPPORTED_ORMS,
  SUPPORTED_QUEUES,
  SUPPORTED_STACKS,
  SUPPORTED_STRUCTURES,
  generateProject,
} from '../src/index.js';
import { color, selectPrompt, textPrompt } from '../src/prompts.js';

const HELP_TEXT = `
express_folder_genrater — Scaffold Express APIs with DBs, Redis, Rate Limiting, Queues & AI
Author: niteshxe.dev

Usage:
  express_folder_genrater [project-name] [options]

Options:
  --name <name>           Project name (default: express-app)
  --dir <path>            Target directory (defaults to ./<name>)
  --structure <type>      Folder type: ${SUPPORTED_STRUCTURES.join(' | ')} (default: layered)
  --lang <lang>           Language: ${SUPPORTED_LANGS.join(' | ')} (default: js)
  --db <type>             Database: ${SUPPORTED_DBS.join(' | ')} (default: mongo)
  --orm <orm>             SQL ORM: ${SUPPORTED_ORMS.join(' | ')} (default: sequelize)
  --dialect <dialect>     SQL dialect: ${SUPPORTED_DIALECTS.join(' | ')} (default: postgres)
  --redis                 Include Redis (ioredis)
  --rate-limit            Include Express rate limiting
  --queue <queue>         Message queue: ${SUPPORTED_QUEUES.join(' | ')} (default: none)
  --ai <framework>        AI framework: ${SUPPORTED_AIS.join(' | ')} (default: none)
  --stack <stack>         Preset stack: ${SUPPORTED_STACKS.join(' | ')} (default: express)
  -y, --yes               Skip interactive prompts and use defaults/flags
  -h, --help              Show this help message
  -v, --version           Show version
`;

const STRUCTURE_CHOICES = [
  { value: 'minimal', label: 'Minimal / Simple', hint: 'Small APIs & quick prototypes' },
  { value: 'mvc', label: 'Standard MVC', hint: 'Routes, controllers, models, middlewares' },
  { value: 'layered', label: 'Layered', hint: 'Controller → Service → Repository → Model' },
  { value: 'modular', label: 'Feature-Based / Modular', hint: 'Self-contained domain modules' },
  { value: 'production', label: 'Production / Enterprise', hint: 'Jobs, docs, logger, rate limiter, tests' },
];

const LANG_CHOICES = [
  { value: 'js', label: 'JavaScript (ESM)', hint: 'import / export' },
  { value: 'ts', label: 'TypeScript', hint: 'Strict TS + ts-node-dev' },
];

const DB_CHOICES = [
  { value: 'none', label: 'No DB', hint: 'Skip DB setup (bring your own)' },
  { value: 'mongo', label: 'MongoDB', hint: 'Mongoose ODM' },
  { value: 'sql', label: 'SQL', hint: 'PostgreSQL / MySQL / SQLite' },
  { value: 'both', label: 'Both (MongoDB + SQL)', hint: 'Dual-DB with isolated repositories' },
];

const ORM_CHOICES = [
  { value: 'sequelize', label: 'Sequelize', hint: 'Mature ORM with migrations & seeders' },
  { value: 'prisma', label: 'Prisma', hint: 'Type-safe schema-first ORM' },
  { value: 'knex', label: 'Knex.js', hint: 'Query builder & raw SQL' },
  { value: 'typeorm', label: 'TypeORM', hint: 'Decorator-based entities' },
];

const DIALECT_CHOICES = [
  { value: 'postgres', label: 'PostgreSQL' },
  { value: 'mysql', label: 'MySQL / MariaDB' },
  { value: 'sqlite', label: 'SQLite' },
];

const REDIS_CHOICES = [
  { value: false, label: 'No', hint: 'Skip Redis' },
  { value: true, label: 'Yes', hint: 'ioredis client + REDIS_URL' },
];

const RATE_LIMIT_CHOICES = [
  { value: false, label: 'No', hint: 'No rate-limiting middleware' },
  { value: true, label: 'Yes', hint: 'express-rate-limit (uses RedisStore if Redis enabled)' },
];

const QUEUE_CHOICES = [
  { value: 'none', label: 'None', hint: 'No message queue' },
  { value: 'bullmq', label: 'BullMQ', hint: 'Redis-backed job queue & worker' },
  { value: 'rabbitmq', label: 'RabbitMQ', hint: 'amqplib channel & publisher' },
];

const AI_CHOICES = [
  { value: 'none', label: 'None', hint: 'No AI framework' },
  { value: 'langchain', label: 'LangChain.js', hint: 'Agents, tool calling, Zod, /api/ai route' },
];

async function runInteractive(initial) {
  console.log(
    `\n${color.bold(color.cyan('express_folder_genrater'))} ${color.dim('v1.0.0 · by niteshxe.dev')}\n`
  );

  // 1. Project name
  const name = await textPrompt({
    message: 'Project name:',
    defaultValue: initial.name,
  });

  // 2. Folder type / structure
  const structure = await selectPrompt({
    message: 'Select a folder structure:',
    choices: STRUCTURE_CHOICES,
  });

  // 3. Language
  const lang = await selectPrompt({
    message: 'Select a language:',
    choices: LANG_CHOICES,
  });

  // 4. Database (+ ORM/Dialect if SQL or Both)
  const db = await selectPrompt({
    message: 'Select a database:',
    choices: DB_CHOICES,
  });

  let orm = initial.orm;
  let dialect = initial.dialect;
  if (db === 'sql' || db === 'both') {
    orm = await selectPrompt({
      message: 'Select a SQL ORM / query builder:',
      choices: ORM_CHOICES,
    });
    dialect = await selectPrompt({
      message: 'Select a SQL dialect:',
      choices: DIALECT_CHOICES,
    });
  }

  // 5. Redis
  const redis = await selectPrompt({
    message: 'Include Redis?',
    choices: REDIS_CHOICES,
  });

  // 6. Rate limiting
  const rateLimit = await selectPrompt({
    message: 'Include rate limiting?',
    choices: RATE_LIMIT_CHOICES,
  });

  // 7. Message queue
  const queue = await selectPrompt({
    message: 'Select a message queue:',
    choices: QUEUE_CHOICES,
  });

  // 8. AI framework
  const ai = await selectPrompt({
    message: 'Select an AI framework:',
    choices: AI_CHOICES,
  });

  return {
    ...initial,
    stack: 'express',
    name,
    structure,
    lang,
    db,
    orm,
    dialect,
    redis,
    rateLimit,
    queue,
    ai,
  };
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      stack: { type: 'string' },
      name: { type: 'string' },
      dir: { type: 'string' },
      db: { type: 'string' },
      structure: { type: 'string' },
      orm: { type: 'string' },
      dialect: { type: 'string' },
      lang: { type: 'string' },
      redis: { type: 'boolean', default: false },
      'rate-limit': { type: 'boolean', default: false },
      queue: { type: 'string' },
      ai: { type: 'string' },
      memory: { type: 'boolean' },
      'no-memory': { type: 'boolean', default: false },
      server: { type: 'boolean' },
      'no-server': { type: 'boolean', default: false },
      yes: { type: 'boolean', short: 'y', default: false },
      help: { type: 'boolean', short: 'h', default: false },
      version: { type: 'boolean', short: 'v', default: false },
    },
  });

  if (values.help) {
    console.log(HELP_TEXT.trim());
    return;
  }

  if (values.version) {
    console.log('1.0.0');
    return;
  }

  const hasExplicitFlags = Boolean(
    positionals[0] ||
      values.stack ||
      values.name ||
      values.db ||
      values.structure ||
      values.orm ||
      values.lang ||
      values.redis ||
      values['rate-limit'] ||
      values.queue ||
      values.ai ||
      values.yes
  );

  const stack = values.stack || DEFAULT_OPTIONS.stack;
  let options = {
    stack,
    name: values.name || positionals[0] || (stack === 'langchain' ? 'langchain-app' : DEFAULT_OPTIONS.name),
    db: values.db || DEFAULT_OPTIONS.db,
    structure: values.structure || DEFAULT_OPTIONS.structure,
    orm: values.orm || DEFAULT_OPTIONS.orm,
    dialect: values.dialect || DEFAULT_OPTIONS.dialect,
    lang: values.lang || DEFAULT_OPTIONS.lang,
    redis: values.redis,
    rateLimit: values['rate-limit'],
    queue: values.queue || DEFAULT_OPTIONS.queue,
    ai: values.ai || DEFAULT_OPTIONS.ai,
    memory: values['no-memory'] ? false : values.memory !== undefined ? values.memory : stack === 'langchain' ? false : true,
    server: values['no-server'] ? false : values.server !== undefined ? values.server : values.redis,
    targetDir: values.dir,
  };

  if (!hasExplicitFlags && process.stdin.isTTY) {
    options = await runInteractive(options);
  }

  if (!options.targetDir) {
    options.targetDir = path.resolve(process.cwd(), options.name);
  }

  if (options.stack === 'langchain') {
    console.log(`\n${color.dim('Generating standalone LangChain preset (no Express domain routes)')}`);
  }
  console.log(`\n${color.dim(`Scaffolding project in ${options.targetDir}...`)}`);
  const result = await generateProject(options);

  if (result.options._autoRedisFromQueue) {
    console.log(`${color.yellow('Note:')} BullMQ requires Redis; enabled --redis automatically.`);
  }

  console.log(`\n${color.green('Done.')} Created ${color.bold(result.options.name)} (${result.fileCount} files)`);
  const extras = [
    result.options.redis || result.options.queue === 'bullmq' ? 'redis' : null,
    result.options.rateLimit ? 'rate-limit' : null,
    result.options.queue !== 'none' ? result.options.queue : null,
    result.options.ai !== 'none' ? result.options.ai : null,
  ].filter(Boolean);

  console.log(
    `  ${color.dim('Stack:')} ${result.options.structure} · ${result.options.lang} · ${result.options.db}` +
      (result.options.db === 'sql' || result.options.db === 'both'
        ? ` · ${result.options.orm} (${result.options.dialect})`
        : '') +
      (extras.length ? ` · ${extras.join(', ')}` : '')
  );

  const relDir = path.relative(process.cwd(), result.targetDir);
  console.log('\nNow run:\n');
  if (relDir && relDir !== '.') {
    console.log(`  ${color.cyan(`cd ${relDir}`)}`);
  }
  console.log(`  ${color.cyan('npm install')}`);
  if ((result.options.db === 'sql' || result.options.db === 'both') && result.options.orm === 'prisma') {
    console.log(`  ${color.cyan('npm run prisma:generate')}`);
  }
  console.log(`  ${color.cyan('npm run dev')}\n`);
}

main().catch((err) => {
  if (err.message === 'Cancelled by user') {
    console.log(`\n${color.red('✖')} Operation cancelled`);
    process.exit(0);
  }
  console.error(`${color.red('Error:')} ${err.message}`);
  process.exit(1);
});
