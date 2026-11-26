import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  SUPPORTED_DBS,
  SUPPORTED_ORMS,
  SUPPORTED_STRUCTURES,
  buildProjectFiles,
  generateProject,
  normalizeOptions,
} from '../src/index.js';

const execFileAsync = promisify(execFile);

test('buildProjectFiles generates expected files across all db & structure combinations', () => {
  for (const db of SUPPORTED_DBS) {
    for (const structure of SUPPORTED_STRUCTURES) {
      const { files } = buildProjectFiles({
        name: `app-${db}-${structure}`,
        db,
        structure,
        orm: 'sequelize',
        dialect: 'postgres',
        lang: 'js',
      });
      assert.ok(files.has('package.json'));
      assert.ok(files.has('.env'));
      assert.ok(files.has('.env.example'));
      assert.ok(files.has('server.js'));
      const pkg = JSON.parse(files.get('package.json'));
      assert.equal(pkg.name, `app-${db}-${structure}`);
      assert.equal(pkg.type, 'module');
      assert.match(files.get('server.js'), /^import /m);
      assert.doesNotMatch(files.get('server.js'), /\brequire\(/);
      assert.ok(pkg.dependencies.express);
      if (db === 'mongo' || db === 'both') {
        assert.ok(pkg.dependencies.mongoose);
      }
      if (db === 'sql' || db === 'both') {
        assert.ok(pkg.dependencies.sequelize);
      }
    }
  }
});

test('buildProjectFiles supports all SQL ORMs and TypeScript', () => {
  for (const orm of SUPPORTED_ORMS) {
    const { files } = buildProjectFiles({
      name: `ts-${orm}`,
      db: 'both',
      structure: 'modular',
      orm,
      dialect: 'postgres',
      lang: 'ts',
    });
    assert.ok(files.has('tsconfig.json'));
    assert.ok(files.has('nodemon.json'));
    assert.ok(files.has('src/server.ts'));
    assert.ok(files.has('src/app.ts'));
    if (orm === 'prisma') {
      assert.ok(files.has('prisma/schema.prisma'));
    } else if (orm === 'knex') {
      assert.ok(files.has('knexfile.js'));
    }
  }
});

test('rejects invalid options cleanly', () => {
  assert.throws(
    () => buildProjectFiles({ name: 'bad', db: 'redis' }),
    /Invalid db/
  );
  assert.throws(
    () => buildProjectFiles({ name: 'bad', structure: 'unknown' }),
    /Invalid structure/
  );
});

test('CLI generates a valid project on disk and passes node --check on all JS files', async () => {
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'create-express-db-'));
  try {
    const targetDir = path.join(tmpRoot, 'dual-app');
    const { stdout } = await execFileAsync('node', [
      path.resolve('bin/cli.js'),
      'dual-app',
      '--dir',
      targetDir,
      '--db',
      'both',
      '--structure',
      'layered',
      '--orm',
      'sequelize',
      '--dialect',
      'postgres',
      '--lang',
      'js',
    ]);

    assert.match(stdout, /Created dual-app/);
    const serverStat = await fs.stat(path.join(targetDir, 'server.js'));
    assert.ok(serverStat.isFile());

    // Syntax check generated JS files
    await execFileAsync('node', ['--check', path.join(targetDir, 'server.js')]);
    await execFileAsync('node', ['--check', path.join(targetDir, 'src/app.js')]);
    await execFileAsync('node', ['--check', path.join(targetDir, 'src/config/mongo.js')]);
    await execFileAsync('node', ['--check', path.join(targetDir, 'src/config/sql.js')]);
  } finally {
    await fs.rm(tmpRoot, { recursive: true, force: true });
  }
});

test('generateProject writes TypeScript production project', async () => {
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'create-express-db-ts-'));
  try {
    const result = await generateProject({
      name: 'prod-ts',
      targetDir: path.join(tmpRoot, 'prod-ts'),
      db: 'both',
      structure: 'production',
      orm: 'prisma',
      dialect: 'mysql',
      lang: 'ts',
    });
    assert.ok(result.fileCount > 15);
    assert.ok(result.files.includes('prisma/schema.prisma'));
    assert.ok(result.files.includes('src/tests/health.test.ts'));
  } finally {
    await fs.rm(tmpRoot, { recursive: true, force: true });
  }
});

test('buildProjectFiles supports LangChain.js across mongo, sql, both, and fullstack+redis', () => {
  const mongo = buildProjectFiles({ stack: 'langchain', name: 'lc-mongo', db: 'mongo' });
  assert.ok(mongo.files.has('src/agents/mongoAgent.ts'));
  assert.ok(!mongo.files.has('src/memory/chatHistory.ts')); // memory defaults to false in standalone preset
  assert.ok(mongo.files.has('src/config/cache.ts'));
  assert.ok(!mongo.files.has('src/config/redis.ts'));

  const sql = buildProjectFiles({ stack: 'langchain', name: 'lc-sql', db: 'sql', memory: true });
  assert.ok(sql.files.has('prisma/schema.prisma'));
  assert.ok(sql.files.has('src/agents/sqlAgent.ts'));
  assert.ok(sql.files.has('src/memory/chatHistory.ts'));

  const full = buildProjectFiles({
    stack: 'langchain',
    name: 'lc-full',
    db: 'both',
    redis: true,
    memory: true,
    server: true,
  });
  assert.ok(full.files.has('src/agents/fullAgent.ts'));
  assert.ok(full.files.has('src/repositories/sql/userRepository.ts'));
  assert.ok(full.files.has('src/repositories/mongo/activityRepository.ts'));
  assert.ok(full.files.has('src/config/redis.ts'));
  assert.ok(full.files.has('src/config/cache.ts'));
  assert.ok(full.files.has('src/middlewares/rateLimiter.ts'));
  assert.ok(full.files.has('src/middlewares/errorMiddleware.ts'));
  assert.ok(full.files.has('src/controllers/agentController.ts'));
  assert.ok(full.files.has('src/routes/agentRoutes.ts'));
  assert.ok(full.files.has('src/routes/index.ts'));
  assert.ok(full.files.has('src/app.ts'));
  assert.ok(full.files.has('src/server.ts'));
  const pkg = JSON.parse(full.files.get('package.json'));
  assert.ok(pkg.dependencies['@langchain/core']);
  assert.ok(pkg.dependencies['@langchain/redis']);
  assert.ok(pkg.dependencies['rate-limit-redis']);
});

test('buildProjectFiles composes Redis, rate limiting, BullMQ/RabbitMQ, and LangChain AI on Express', () => {
  const bull = buildProjectFiles({
    name: 'express-bull-ai',
    structure: 'layered',
    lang: 'js',
    db: 'both',
    orm: 'sequelize',
    redis: true,
    rateLimit: true,
    queue: 'bullmq',
    ai: 'langchain',
  });

  assert.ok(bull.files.has('src/config/redis.js'));
  assert.ok(bull.files.has('src/middlewares/rateLimiter.js'));
  assert.ok(bull.files.has('src/queues/bullmq/queue.js'));
  assert.ok(bull.files.has('src/queues/bullmq/worker.js'));
  assert.ok(bull.files.has('src/ai/agents/assistantAgent.js'));
  assert.ok(bull.files.has('src/controllers/aiController.js'));
  assert.ok(bull.files.has('src/routes/aiRoutes.js'));
  assert.match(bull.files.get('src/app.js'), /\/api\/ai/);
  assert.match(bull.files.get('src/app.js'), /apiRateLimiter/);

  const rabbit = buildProjectFiles({
    name: 'express-rabbit',
    structure: 'modular',
    lang: 'ts',
    db: 'sql',
    orm: 'prisma',
    queue: 'rabbitmq',
    ai: 'langchain',
  });
  assert.ok(rabbit.files.has('src/config/rabbitmq.ts'));
  assert.ok(rabbit.files.has('src/queues/rabbitmq/consumer.ts'));
  assert.ok(rabbit.files.has('src/modules/ai/ai.controller.ts'));
  assert.ok(rabbit.files.has('src/modules/ai/ai.routes.ts'));
});

test('queue=bullmq implicitly sets redis=true', () => {
  const opts = normalizeOptions({ stack: 'express', db: 'mongo', queue: 'bullmq', redis: false });
  assert.equal(opts.redis, true);
  assert.equal(opts._autoRedisFromQueue, true);
});

test('--ai langchain without --redis still emits ai/config/cache.ts with InMemoryCache', () => {
  const { files } = buildProjectFiles({ stack: 'express', lang: 'ts', db: 'mongo', ai: 'langchain', redis: false });
  assert.ok(files.has('src/ai/config/cache.ts'));
  assert.match(files.get('src/ai/config/cache.ts'), /InMemoryCache/);
  assert.doesNotMatch(files.get('src/ai/config/cache.ts'), /RedisCache/);
});

test('--ai langchain --redis upgrades ai/config/cache.ts to RedisCache', () => {
  const { files } = buildProjectFiles({ stack: 'express', lang: 'ts', db: 'mongo', ai: 'langchain', redis: true });
  assert.match(files.get('src/ai/config/cache.ts'), /RedisCache/);
});

test('.env.example has OPENAI_API_KEY when ai=langchain', () => {
  const { files } = buildProjectFiles({ stack: 'express', db: 'mongo', ai: 'langchain' });
  assert.match(files.get('.env.example'), /OPENAI_API_KEY/);
});

test('AMQP_URL only when queue=rabbitmq', () => {
  const withRabbit = buildProjectFiles({ stack: 'express', db: 'mongo', queue: 'rabbitmq' });
  const noRabbit = buildProjectFiles({ stack: 'express', db: 'mongo' });
  assert.match(withRabbit.files.get('.env.example'), /AMQP_URL/);
  assert.doesNotMatch(noRabbit.files.get('.env.example'), /AMQP_URL/);
});

test('langchain preset + rate-limit emits rateLimiter.ts and app.ts', () => {
  const { files } = buildProjectFiles({ stack: 'langchain', db: 'mongo', rateLimit: true });
  assert.ok(files.has('src/middlewares/rateLimiter.ts'));
  assert.ok(files.has('src/app.ts'));
  assert.ok(files.has('src/server.ts'));
  assert.match(files.get('src/middlewares/rateLimiter.ts'), /MemoryStore/);

  assert.throws(
    () => normalizeOptions({ stack: 'langchain', db: 'mongo', rateLimit: true, server: false }),
    /requires an HTTP server/
  );
});

test('--memory defaults to false for langchain preset and --ai langchain, true for plain express', () => {
  assert.equal(normalizeOptions({ stack: 'langchain', db: 'mongo' }).memory, false);
  assert.equal(normalizeOptions({ stack: 'express', db: 'mongo', ai: 'langchain' }).memory, false);
  assert.equal(normalizeOptions({ stack: 'express', db: 'mongo' }).memory, true);
});

test('all SQL ORMs work in both express and langchain stacks', () => {
  for (const orm of SUPPORTED_ORMS) {
    const exp = buildProjectFiles({ stack: 'express', db: 'sql', orm, dialect: 'postgres' });
    assert.ok(exp.files.has('src/config/db.js'));

    const lc = buildProjectFiles({ stack: 'langchain', db: 'sql', orm, dialect: 'postgres' });
    if (orm === 'prisma') {
      assert.ok(lc.files.has('prisma/schema.prisma'));
      assert.ok(lc.files.has('src/config/prisma.ts'));
    } else {
      assert.ok(lc.files.has('src/config/sql.ts'));
    }
  }
});

test('db=none skips database configs and dependencies so users can bring their own DB', () => {
  const exp = buildProjectFiles({
    stack: 'express',
    name: 'no-db-api',
    db: 'none',
    structure: 'layered',
    redis: true,
    ai: 'langchain',
  });
  assert.ok(!exp.files.has('src/config/db.js'));
  assert.ok(!exp.files.has('src/config/mongo.js'));
  assert.ok(!exp.files.has('src/config/sql.js'));
  assert.ok(exp.files.has('src/config/redis.js'));
  assert.ok(exp.files.has('src/ai/agents/assistantAgent.js'));
  const pkg = JSON.parse(exp.files.get('package.json'));
  assert.ok(!pkg.dependencies.mongoose);
  assert.ok(!pkg.dependencies.sequelize);
  assert.doesNotMatch(exp.files.get('server.js'), /connectMongo|connectSql/);

  const lc = buildProjectFiles({ stack: 'langchain', name: 'no-db-lc', db: 'none' });
  assert.ok(lc.files.has('src/agents/agent.ts'));
  assert.ok(lc.files.has('src/tools/echoTool.ts'));
});
