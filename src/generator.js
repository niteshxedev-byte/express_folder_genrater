import fs from 'node:fs/promises';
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
} from './constants.js';
import {
  buildAiFeatureFiles,
  buildQueueFiles,
  buildRateLimiterMiddleware,
  buildRedisConfig,
} from './templates/extras.js';
import { buildLangChainFiles } from './templates/langchain.js';
import {
  buildApiError,
  buildApiResponse,
  buildAsyncHandler,
  buildAuthMiddleware,
  buildEnvFile,
  buildErrorMiddleware,
  buildGitignore,
  buildLogger,
  buildNodemonJson,
  buildPackageJson,
  buildRateLimiter,
  buildTsConfig,
  buildValidateMiddleware,
} from './templates/common.js';
import {
  buildKnexfile,
  buildMongoConfig,
  buildPrismaSchema,
  buildSequelizeConfigJson,
  buildSqlConfig,
} from './templates/database.js';
import {
  buildAppFile,
  buildController,
  buildMongoModel,
  buildRepository,
  buildRoutes,
  buildServerFile,
  buildService,
  buildSqlModel,
  buildValidation,
} from './templates/modules.js';

function assertOption(value, supported, label) {
  if (!supported.includes(value)) {
    throw new Error(`Invalid ${label} "${value}". Supported: ${supported.join(', ')}`);
  }
}

export function normalizeOptions(raw = {}) {
  const stack = raw.stack || DEFAULT_OPTIONS.stack;
  assertOption(stack, SUPPORTED_STACKS, 'stack');

  const opts = {
    stack,
    name: (raw.name || (stack === 'langchain' ? 'langchain-app' : DEFAULT_OPTIONS.name)).trim(),
    db: raw.db || DEFAULT_OPTIONS.db,
    structure: raw.structure || DEFAULT_OPTIONS.structure,
    orm: raw.orm || (stack === 'langchain' ? 'prisma' : DEFAULT_OPTIONS.orm),
    dialect: raw.dialect || DEFAULT_OPTIONS.dialect,
    lang: stack === 'langchain' ? 'ts' : raw.lang || DEFAULT_OPTIONS.lang,
    redis: Boolean(raw.redis),
    _autoRedisFromQueue: false,
    rateLimit: Boolean(raw.rateLimit),
    queue: raw.queue || DEFAULT_OPTIONS.queue,
    ai: raw.ai || DEFAULT_OPTIONS.ai,
    memory:
      raw.memory !== undefined
        ? Boolean(raw.memory)
        : stack === 'langchain' || (raw.ai || DEFAULT_OPTIONS.ai) === 'langchain'
          ? false
          : DEFAULT_OPTIONS.memory,
    server:
      raw.server !== undefined
        ? Boolean(raw.server)
        : stack === 'langchain'
          ? true
          : Boolean(raw.redis),
    targetDir: raw.targetDir,
  };

  if (!opts.name || /[\\/:*?"<>|]/.test(opts.name)) {
    throw new Error(`Invalid project name "${opts.name}".`);
  }

  assertOption(opts.db, SUPPORTED_DBS, 'db');
  assertOption(opts.structure, SUPPORTED_STRUCTURES, 'structure');
  assertOption(opts.orm, SUPPORTED_ORMS, 'orm');
  assertOption(opts.dialect, SUPPORTED_DIALECTS, 'dialect');
  assertOption(opts.lang, SUPPORTED_LANGS, 'lang');
  assertOption(opts.queue, SUPPORTED_QUEUES, 'queue');
  assertOption(opts.ai, SUPPORTED_AIS, 'ai');

  if (opts.queue === 'bullmq' && !opts.redis) {
    opts.redis = true;
    opts._autoRedisFromQueue = true;
  }

  if (opts.stack === 'langchain' && opts.rateLimit && !opts.server) {
    throw new Error(
      '--rate-limit requires an HTTP server; use --stack express --ai langchain or omit --no-server'
    );
  }

  return opts;
}

/**
 * Build an in-memory map of relative file paths -> file contents.
 */
export function buildProjectFiles(rawOptions) {
  const opts = normalizeOptions(rawOptions);
  if (opts.stack === 'langchain') {
    return { opts, files: buildLangChainFiles(opts) };
  }
  const { db, structure, orm, dialect, lang, name } = opts;
  const isTs = lang === 'ts';
  const ext = isTs ? 'ts' : 'js';
  const usesMongo = db === 'mongo' || db === 'both';
  const usesSql = db === 'sql' || db === 'both';
  const base = structure === 'minimal' && !isTs ? '' : 'src/';

  const files = new Map();

  // Root config files
  files.set('package.json', buildPackageJson(opts));
  files.set('.env', buildEnvFile(opts, false));
  files.set('.env.example', buildEnvFile(opts, true));
  files.set('.gitignore', buildGitignore());

  if (isTs) {
    files.set('tsconfig.json', buildTsConfig());
    files.set('nodemon.json', buildNodemonJson(true));
  }

  // Database config & ORM metadata
  if (db === 'mongo') {
    files.set(`${base}config/${isTs ? 'mongo' : 'db'}.${ext}`, buildMongoConfig(isTs));
  } else if (db === 'sql') {
    files.set(`${base}config/${isTs ? 'sql' : 'db'}.${ext}`, buildSqlConfig(orm, dialect, isTs));
  } else if (db === 'both') {
    files.set(`${base}config/mongo.${ext}`, buildMongoConfig(isTs));
    files.set(`${base}config/sql.${ext}`, buildSqlConfig(orm, dialect, isTs));
  }

  if (usesSql) {
    if (orm === 'prisma') {
      files.set('prisma/schema.prisma', buildPrismaSchema(dialect));
      files.set('prisma/seed.js', `// Add Prisma seed logic here\nconsole.log('Seed complete');\n`);
    } else if (orm === 'knex') {
      files.set('knexfile.js', buildKnexfile(dialect));
      files.set('src/db/migrations/.gitkeep', '');
      files.set('src/db/seeds/.gitkeep', '');
    } else if (orm === 'sequelize' && structure !== 'minimal') {
      files.set('config/config.json', buildSequelizeConfigJson(name, dialect));
      files.set('migrations/.gitkeep', '');
      files.set('seeders/.gitkeep', '');
    }
  }

  // Shared middlewares & utils
  if (structure !== 'minimal') {
    const authMwFile = isTs ? 'auth.middleware.ts' : 'authMiddleware.js';
    const errMwFile = isTs ? 'error.middleware.ts' : 'errorMiddleware.js';
    files.set(`${base}middlewares/${authMwFile}`, buildAuthMiddleware(isTs));
    files.set(`${base}middlewares/${errMwFile}`, buildErrorMiddleware(isTs));
    files.set(`${base}utils/ApiError.${ext}`, buildApiError(isTs));
    files.set(`${base}utils/asyncHandler.${ext}`, buildAsyncHandler(isTs));
  }

  if (structure === 'production') {
    files.set(`${base}config/logger.${ext}`, buildLogger(isTs));
    files.set(`${base}middlewares/validateMiddleware.${ext}`, buildValidateMiddleware(isTs));
    files.set(`${base}utils/ApiResponse.${ext}`, buildApiResponse(isTs));
    files.set(`${base}jobs/cleanupJob.${ext}`, `// Scheduled background job placeholder\n`);
    files.set(`${base}docs/swagger.${ext}`, `// OpenAPI / Swagger configuration placeholder\n`);
    files.set(
      `${base}tests/health.test.${ext}`,
      `// Add Jest + Supertest integration tests here\ndescribe('Health check', () => {\n  it('placeholder', () => expect(true).toBe(true));\n});\n`
    );
  }

  // Composable features: Redis, Rate Limiting, Message Queue, AI Framework
  const usesRedis = Boolean(opts.redis || opts.queue === 'bullmq');
  const usesRateLimit = Boolean(opts.rateLimit || structure === 'production');

  if (usesRedis) {
    files.set(`${base}config/redis.${ext}`, buildRedisConfig(isTs));
  }
  if (usesRateLimit) {
    files.set(
      `${base}middlewares/rateLimiter.${ext}`,
      buildRateLimiterMiddleware(usesRedis, isTs, '../config/redis')
    );
  }
  if (opts.queue !== 'none') {
    for (const [p, content] of buildQueueFiles(opts.queue, isTs, base).entries()) {
      files.set(p, content);
    }
  }

  // Feature / Layer files
  const routeMounts = [];
  const isModular = structure === 'modular' || structure === 'production';
  const hasLayers = ['layered', 'modular', 'production'].includes(structure);

  const addEntity = (entityName, kind) => {
    const lower = entityName.toLowerCase();
    const configFile = db === 'both' ? kind : isTs ? kind : 'db';

    if (isModular) {
      const modDir = `${base}modules/${lower}`;
      const modelFile = `${lower}.${kind === 'mongo' ? 'mongo' : 'sql'}.model.${ext}`;
      const skipModel = kind === 'sql' && orm === 'prisma';

      if (!skipModel) {
        files.set(
          `${modDir}/${modelFile}`,
          kind === 'mongo'
            ? buildMongoModel(entityName, isTs)
            : buildSqlModel(entityName, orm, isTs, `../../config/${configFile}`)
        );
      }

      const repoDepPath =
        kind === 'mongo'
          ? `./${lower}.mongo.model`
          : orm === 'sequelize'
            ? `./${lower}.sql.model`
            : `../../config/${configFile}`;

      files.set(
        `${modDir}/${lower}.repository.${ext}`,
        buildRepository(kind, entityName, orm, isTs, repoDepPath)
      );
      files.set(
        `${modDir}/${lower}.service.${ext}`,
        buildService(entityName, isTs, `./${lower}.repository`)
      );
      files.set(
        `${modDir}/${lower}.controller.${ext}`,
        buildController(entityName, isTs, `./${lower}.service`, true)
      );
      files.set(
        `${modDir}/${lower}.routes.${ext}`,
        buildRoutes(entityName, isTs, `./${lower}.controller`)
      );
      files.set(`${modDir}/${lower}.validation.${ext}`, buildValidation(entityName, isTs));
      if (structure === 'production') {
        files.set(
          `${modDir}/${lower}.constants.${ext}`,
          isTs
            ? `export const ${entityName.toUpperCase()}_STATUS = { ACTIVE: 'active' } as const;\n`
            : `export const ${entityName.toUpperCase()}_STATUS = { ACTIVE: 'active' };\n`
        );
      }

      routeMounts.push({
        varName: `${lower}Routes`,
        importPath: `./modules/${lower}/${lower}.routes`,
        mountPath: `/api/${lower}s`,
      });
      return;
    }

    // Minimal, MVC, or Layered
    const dbSubdir = db === 'both' ? `${kind}/` : '';
    const modelPath = `${base}models/${dbSubdir}${entityName}.${ext}`;
    const skipModel = kind === 'sql' && orm === 'prisma';

    if (!skipModel) {
      const cfgRel = db === 'both' ? `../../config/${configFile}` : `../config/${configFile}`;
      files.set(
        modelPath,
        kind === 'mongo'
          ? buildMongoModel(entityName, isTs)
          : buildSqlModel(entityName, orm, isTs, cfgRel)
      );
    }

    if (hasLayers) {
      const repoDep =
        kind === 'mongo'
          ? `${db === 'both' ? '../..' : '..'}/models/${dbSubdir}${entityName}`
          : orm === 'sequelize'
            ? `${db === 'both' ? '../..' : '..'}/models/${dbSubdir}${entityName}`
            : `${db === 'both' ? '../..' : '..'}/config/${configFile}`;

      files.set(
        `${base}repositories/${dbSubdir}${lower}Repository.${ext}`,
        buildRepository(kind, entityName, orm, isTs, repoDep)
      );
      files.set(
        `${base}services/${lower}Service.${ext}`,
        buildService(entityName, isTs, `../repositories/${dbSubdir}${lower}Repository`)
      );
      files.set(
        `${base}validations/${lower}Validation.${ext}`,
        buildValidation(entityName, isTs)
      );
    }

    const controllerDep = hasLayers
      ? `../services/${lower}Service`
      : `../models/${dbSubdir}${entityName}`;
    files.set(
      `${base}controllers/${lower}Controller.${ext}`,
      buildController(entityName, isTs, controllerDep, hasLayers)
    );
    files.set(
      `${base}routes/${lower}Routes.${ext}`,
      buildRoutes(entityName, isTs, `../controllers/${lower}Controller`)
    );

    routeMounts.push({
      varName: `${lower}Routes`,
      importPath: `./routes/${lower}Routes`,
      mountPath: `/api/${lower}s`,
    });
  };

  if (usesSql) addEntity('User', 'sql');
  if (usesMongo) addEntity(usesSql ? 'Product' : 'User', 'mongo');

  if (opts.ai === 'langchain') {
    for (const [p, content] of buildAiFeatureFiles(opts.ai, usesRedis, isTs, base, isModular).entries()) {
      files.set(p, content);
    }
    routeMounts.push({
      varName: 'aiRoutes',
      importPath: isModular ? './modules/ai/ai.routes' : './routes/aiRoutes',
      mountPath: '/api/ai',
    });
  }

  // App & Server entrypoints
  files.set(`${base}app.${ext}`, buildAppFile(opts, routeMounts));
  files.set(isTs ? 'src/server.ts' : 'server.js', buildServerFile(opts));

  return { opts, files };
}

/**
 * Generate a project on disk at targetDir.
 */
export async function generateProject(rawOptions) {
  const { opts, files } = buildProjectFiles(rawOptions);
  const targetDir = path.resolve(opts.targetDir || opts.name);

  for (const [relPath, content] of files.entries()) {
    const fullPath = path.join(targetDir, relPath);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, content, 'utf8');
  }

  return {
    targetDir,
    options: opts,
    fileCount: files.size,
    files: Array.from(files.keys()),
  };
}
