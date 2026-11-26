import { DIALECT_PORTS, DIALECT_PROTOCOLS, ORM_PACKAGES } from '../constants.js';
import { buildRateLimiterMiddleware } from './extras.js';

/**
 * Build package.json for LangChain.js (TypeScript) projects.
 */
export function buildLangChainPackageJson(opts) {
  const { name, db, orm = 'prisma', dialect = 'postgres', redis, rateLimit, server } = opts;
  const usesMongo = db === 'mongo' || db === 'both';
  const usesSql = db === 'sql' || db === 'both';
  const useRateLimit = Boolean(rateLimit || redis);

  const dependencies = {
    langchain: '^0.3.6',
    '@langchain/core': '^0.3.18',
    '@langchain/openai': '^0.3.14',
    '@langchain/community': '^0.3.16',
    zod: '^3.23.8',
    dotenv: '^16.4.5',
  };

  if (usesMongo) {
    dependencies['@langchain/mongodb'] = '^0.1.0';
    dependencies.mongodb = '^6.10.0';
  }

  const devDependencies = {
    typescript: '^5.6.3',
    'ts-node': '^10.9.2',
    '@types/node': '^22.9.0',
  };

  if (usesSql) {
    const ormSpec = ORM_PACKAGES[orm] || ORM_PACKAGES.prisma;
    Object.assign(dependencies, ormSpec.deps, ormSpec.drivers[dialect]);
    Object.assign(devDependencies, ormSpec.devDeps);
  }

  if (redis) {
    dependencies['@langchain/redis'] = '^0.1.1';
    dependencies.ioredis = '^5.4.1';
    dependencies.redis = '^4.7.0';
  }

  if (server || redis) {
    dependencies.express = '^4.21.1';
  }

  if (useRateLimit) {
    dependencies['express-rate-limit'] = '^7.4.1';
    if (redis) {
      dependencies['rate-limit-redis'] = '^4.2.0';
    }
  }

  if (server || redis) {
    devDependencies['@types/express'] = '^5.0.0';
  }

  const scripts = {
    dev: server || redis ? 'ts-node src/server.ts' : 'ts-node src/index.ts',
    build: 'tsc',
    start: server || redis ? 'node dist/server.js' : 'node dist/index.js',
  };

  if (usesSql && orm === 'prisma') {
    scripts['prisma:generate'] = 'prisma generate';
    scripts['prisma:migrate'] = 'prisma migrate dev';
  }

  return (
    JSON.stringify(
      {
        name,
        version: '1.0.0',
        private: true,
        description: `LangChain.js TypeScript app (${db}${redis ? ' + redis' : ''})`,
        main: 'dist/index.js',
        scripts,
        dependencies,
        devDependencies,
      },
      null,
      2
    ) + '\n'
  );
}

/**
 * Build .env / .env.example for LangChain.js projects.
 */
export function buildLangChainEnv(opts, isExample = false) {
  const { name, db, dialect, redis, server } = opts;
  const usesMongo = db === 'mongo' || db === 'both';
  const usesSql = db === 'sql' || db === 'both';

  const lines = [
    'NODE_ENV=development',
    ...(server || redis ? ['PORT=5000'] : []),
    `OPENAI_API_KEY=${isExample ? 'sk-your-openai-api-key' : 'sk-replace-me'}`,
    'OPENAI_MODEL=gpt-4o-mini',
  ];

  if (usesMongo) {
    lines.push(
      `MONGO_URI=mongodb://127.0.0.1:27017/${name.replace(/[^a-zA-Z0-9_-]/g, '_')}`
    );
  }

  if (usesSql) {
    const dbName = name.replace(/[^a-zA-Z0-9_]/g, '_');
    const port = DIALECT_PORTS[dialect];
    const protocol = DIALECT_PROTOCOLS[dialect];
    const databaseUrl =
      dialect === 'sqlite'
        ? 'file:./dev.db'
        : `${protocol}://postgres:${isExample ? 'password' : 'postgres'}@127.0.0.1:${port}/${dbName}`;
    lines.push(`DATABASE_URL=${databaseUrl}`);
  }

  if (redis) {
    lines.push('REDIS_URL=redis://127.0.0.1:6379');
  }

  return lines.join('\n') + '\n';
}

import { buildSqlConfig, buildPrismaSchema } from './database.js';

export function buildLangChainFiles(opts) {
  const { db, orm = 'prisma', dialect, redis, rateLimit, memory, server } = opts;
  const usesMongo = db === 'mongo' || db === 'both';
  const usesSql = db === 'sql' || db === 'both';
  const useServer = Boolean(server || redis);
  const useRateLimit = Boolean(rateLimit || redis);

  const files = new Map();

  files.set('package.json', buildLangChainPackageJson(opts));
  files.set('.env', buildLangChainEnv(opts, false));
  files.set('.env.example', buildLangChainEnv(opts, true));
  files.set(
    '.gitignore',
    ['node_modules/', 'dist/', '.env', '*.log', '*.db', '.DS_Store', ''].join('\n')
  );
  files.set(
    'tsconfig.json',
    JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2022',
          module: 'CommonJS',
          moduleResolution: 'Node',
          rootDir: 'src',
          outDir: 'dist',
          strict: true,
          esModuleInterop: true,
          skipLibCheck: true,
          forceConsistentCasingInFileNames: true,
          resolveJsonModule: true,
        },
        include: ['src/**/*'],
        exclude: ['node_modules', 'dist'],
      },
      null,
      2
    ) + '\n'
  );

  // Logger
  files.set(
    'src/utils/logger.ts',
    `export const logger = {
  info: (msg: string, meta?: unknown) => console.log(\`[INFO] \${msg}\`, meta ?? ''),
  error: (msg: string, err?: unknown) => console.error(\`[ERROR] \${msg}\`, err ?? ''),
};
`
  );

  // Config: MongoDB
  if (usesMongo) {
    files.set(
      'src/config/mongo.ts',
      `import { MongoClient } from 'mongodb';

const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/langchain_app';
export const mongoClient = new MongoClient(uri);

export async function connectMongo() {
  await mongoClient.connect();
  return mongoClient.db();
}
`
    );
  }

  // Config: SQL (all ORMs supported)
  if (usesSql) {
    if (orm === 'prisma') {
      files.set('prisma/schema.prisma', buildPrismaSchema(dialect));
      files.set('src/config/prisma.ts', buildSqlConfig('prisma', dialect, true));
    } else {
      files.set('src/config/sql.ts', buildSqlConfig(orm, dialect, true));
    }
  }

  if (redis) {
    files.set(
      'src/config/redis.ts',
      `import Redis from 'ioredis';

export const redisClient = new Redis(process.env.REDIS_URL || 'redis://127.0.0.1:6379');
`
    );
  }

  if (useRateLimit) {
    files.set(
      'src/middlewares/rateLimiter.ts',
      buildRateLimiterMiddleware(redis, true, '../config/redis')
    );
  }

  // Config: Cache (always generated: InMemoryCache by default, RedisCache when Redis enabled)
  files.set(
    'src/config/cache.ts',
    redis
      ? `import { RedisCache } from '@langchain/community/caches/ioredis';
import { redisClient } from './redis';

export const llmCache = new RedisCache(redisClient, {
  ttl: 3600,
});
`
      : `import { InMemoryCache } from '@langchain/core/caches';

export const llmCache = new InMemoryCache();
`
  );

  // Config: Model
  files.set(
    'src/config/model.ts',
    `import { ChatOpenAI } from '@langchain/openai';
import { llmCache } from './cache';

export const model = new ChatOpenAI({
  model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  temperature: 0,
  cache: llmCache,
});
`
  );

  // Memory
  if (memory) {
    if (usesMongo) {
      const memFile = db === 'both' ? 'src/memory/mongoHistory.ts' : 'src/memory/chatHistory.ts';
      files.set(
        memFile,
        `import { MongoDBChatMessageHistory } from '@langchain/mongodb';
import { mongoClient } from '../config/mongo';

export function getChatHistory(sessionId: string) {
  const collection = mongoClient.db().collection('chat_histories');
  return new MongoDBChatMessageHistory({ collection: collection as never, sessionId });
}
`
      );
    } else {
      files.set(
        'src/memory/chatHistory.ts',
        `// Custom Prisma-backed chat history adapter placeholder
export async function getChatHistory(sessionId: string) {
  return { sessionId, messages: [] };
}
`
      );
    }
  }

  // Repositories + Tools + Agent per DB mode
  if (db === 'both') {
    const sqlRepoCode =
      orm === 'prisma'
        ? `import { prisma } from '../../config/prisma';\n\nexport const userRepository = {\n  async findByEmail(email: string) {\n    return prisma.user.findUnique({ where: { email } });\n  },\n};\n`
        : `import { connectSql } from '../../config/sql';\n\nexport const userRepository = {\n  async findByEmail(email: string) {\n    await connectSql();\n    return { email };\n  },\n};\n`;
    files.set('src/repositories/sql/userRepository.ts', sqlRepoCode);

    files.set(
      'src/repositories/mongo/activityRepository.ts',
      `import { mongoClient } from '../../config/mongo';

export const activityRepository = {
  async searchByKeyword(keyword: string) {
    const col = mongoClient.db().collection('activities');
    return col.find({ message: { $regex: keyword, $options: 'i' } }).limit(10).toArray();
  },
};
`
    );

    files.set(
      'src/tools/sql/userQueryTool.ts',
      `import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { userRepository } from '../../repositories/sql/userRepository';

export const userQueryTool = tool(
  async ({ email }) => {
    const user = await userRepository.findByEmail(email);
    return JSON.stringify(user ?? { found: false });
  },
  {
    name: 'find_sql_user',
    description: 'Look up a user in the SQL database by email address.',
    schema: z.object({
      email: z.string().email().describe('The user email to look up'),
    }),
  }
);
`
    );

    files.set(
      'src/tools/mongo/activitySearchTool.ts',
      `import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { activityRepository } from '../../repositories/mongo/activityRepository';

export const activitySearchTool = tool(
  async ({ keyword }) => {
    const results = await activityRepository.searchByKeyword(keyword);
    return JSON.stringify(results);
  },
  {
    name: 'search_mongo_activity',
    description: 'Search recent activity logs in MongoDB by keyword.',
    schema: z.object({
      keyword: z.string().min(1).describe('Keyword to search in activity logs'),
    }),
  }
);
`
    );

    files.set(
      'src/tools/index.ts',
      `import { userQueryTool } from './sql/userQueryTool';
import { activitySearchTool } from './mongo/activitySearchTool';

export const tools = [userQueryTool, activitySearchTool];
`
    );

    const agentFile = redis ? 'src/agents/fullAgent.ts' : 'src/agents/hybridAgent.ts';
    const agentExport = redis ? 'fullAgent' : 'hybridAgent';
    files.set(
      agentFile,
      `import { model } from '../config/model';
import { tools } from '../tools';

export const ${agentExport} = model.bindTools(tools);
`
    );
  } else if (db === 'mongo') {
    files.set(
      'src/tools/userTool.ts',
      `import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { mongoClient } from '../config/mongo';

export const userTool = tool(
  async ({ email }) => {
    const user = await mongoClient.db().collection('users').findOne({ email });
    return JSON.stringify(user ?? { found: false });
  },
  {
    name: 'get_mongo_user',
    description: 'Fetch a user document from MongoDB by email.',
    schema: z.object({
      email: z.string().email().describe('User email address'),
    }),
  }
);
`
    );

    files.set(
      'src/tools/searchTool.ts',
      `import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { mongoClient } from '../config/mongo';

export const searchTool = tool(
  async ({ query }) => {
    const docs = await mongoClient
      .db()
      .collection('documents')
      .find({ text: { $regex: query, $options: 'i' } })
      .limit(5)
      .toArray();
    return JSON.stringify(docs);
  },
  {
    name: 'search_mongo_docs',
    description: 'Search documents stored in MongoDB.',
    schema: z.object({
      query: z.string().min(1).describe('Search query'),
    }),
  }
);
`
    );

    files.set(
      'src/tools/index.ts',
      `import { userTool } from './userTool';
import { searchTool } from './searchTool';

export const tools = [userTool, searchTool];
`
    );

    files.set(
      'src/agents/mongoAgent.ts',
      `import { model } from '../config/model';
import { tools } from '../tools';

export const mongoAgent = model.bindTools(tools);
`
    );
  } else if (db === 'none') {
    files.set(
      'src/tools/echoTool.ts',
      `import { tool } from '@langchain/core/tools';
import { z } from 'zod';

export const echoTool = tool(
  async ({ message }) => JSON.stringify({ echo: message }),
  {
    name: 'echo_message',
    description: 'Echo a message back to the caller.',
    schema: z.object({
      message: z.string().min(1).describe('Message to echo'),
    }),
  }
);
`
    );

    files.set(
      'src/tools/index.ts',
      `import { echoTool } from './echoTool';

export const tools = [echoTool];
`
    );

    files.set(
      'src/agents/agent.ts',
      `import { model } from '../config/model';
import { tools } from '../tools';

export const agent = model.bindTools(tools);
`
    );
  } else {
    // SQL only
    const sqlToolCode =
      orm === 'prisma'
        ? `import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { prisma } from '../config/prisma';

export const userQueryTool = tool(
  async ({ email }) => {
    const user = await prisma.user.findUnique({ where: { email } });
    return JSON.stringify(user ?? { found: false });
  },
  {
    name: 'find_sql_user',
    description: 'Find a user in SQL via Prisma by email.',
    schema: z.object({
      email: z.string().email().describe('User email address'),
    }),
  }
);
`
        : `import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { connectSql } from '../config/sql';

export const userQueryTool = tool(
  async ({ email }) => {
    await connectSql();
    return JSON.stringify({ email, orm: '${orm}' });
  },
  {
    name: 'find_sql_user',
    description: 'Find a user in SQL (${orm}) by email.',
    schema: z.object({
      email: z.string().email().describe('User email address'),
    }),
  }
);
`;
    files.set('src/tools/userQueryTool.ts', sqlToolCode);

    files.set(
      'src/tools/documentSearchTool.ts',
      `import { tool } from '@langchain/core/tools';
import { z } from 'zod';

export const documentSearchTool = tool(
  async ({ query }) => {
    return JSON.stringify({ query, matches: [] });
  },
  {
    name: 'search_sql_documents',
    description: 'Search indexed documents in SQL / pgvector.',
    schema: z.object({
      query: z.string().min(1).describe('Search query'),
    }),
  }
);
`
    );

    files.set(
      'src/tools/index.ts',
      `import { userQueryTool } from './userQueryTool';
import { documentSearchTool } from './documentSearchTool';

export const tools = [userQueryTool, documentSearchTool];
`
    );

    files.set(
      'src/agents/sqlAgent.ts',
      `import { model } from '../config/model';
import { tools } from '../tools';

export const sqlAgent = model.bindTools(tools);
`
    );
  }

  // Entrypoint: index.ts & optional server.ts
  const agentImport =
    db === 'both'
      ? `import { ${redis ? 'fullAgent' : 'hybridAgent'} as agent } from './agents/${redis ? 'fullAgent' : 'hybridAgent'}';`
      : db === 'mongo'
        ? `import { mongoAgent as agent } from './agents/mongoAgent';`
        : db === 'none'
          ? `import { agent } from './agents/agent';`
          : `import { sqlAgent as agent } from './agents/sqlAgent';`;

  files.set(
    'src/index.ts',
    `import 'dotenv/config';
${agentImport}
import { logger } from './utils/logger';

export async function runPrompt(prompt: string) {
  const response = await agent.invoke(prompt);
  return response;
}

if (require.main === module) {
  runPrompt('Hello! What tools do you have?')
    .then((res) => logger.info('Agent response', res))
    .catch((err) => logger.error('Agent error', err));
}
`
  );

  if (useServer) {
    files.set(
      'src/middlewares/errorMiddleware.ts',
      `import { NextFunction, Request, Response } from 'express';

interface HttpError extends Error {
  statusCode?: number;
}

export function errorMiddleware(
  err: HttpError,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    success: false,
    message: err.message || 'Internal server error',
  });
}
`
    );

    files.set(
      'src/controllers/agentController.ts',
      `import { NextFunction, Request, Response } from 'express';
import { runPrompt } from '../index';

export async function invokeAgent(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (!prompt) {
      res.status(400).json({ success: false, message: 'prompt is required' });
      return;
    }
    const data = await runPrompt(prompt);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}
`
    );

    files.set(
      'src/routes/agentRoutes.ts',
      `import { Router } from 'express';
import { invokeAgent } from '../controllers/agentController';

const router = Router();

router.post('/', invokeAgent);

export default router;
`
    );

    files.set(
      'src/routes/index.ts',
      `import { Router } from 'express';
import agentRoutes from './agentRoutes';

const router = Router();

router.use('/agent', agentRoutes);

export default router;
`
    );

    files.set(
      'src/app.ts',
      `import express from 'express';
${useRateLimit ? `import { apiRateLimiter } from './middlewares/rateLimiter';\n` : ''}import { errorMiddleware } from './middlewares/errorMiddleware';
import apiRoutes from './routes';

const app = express();

app.use(express.json());
${useRateLimit ? `app.use('/api', apiRateLimiter);\n` : ''}
app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api', apiRoutes);
app.use(errorMiddleware);

export default app;
`
    );

    files.set(
      'src/server.ts',
      `import 'dotenv/config';
import app from './app';
import { logger } from './utils/logger';

const PORT = Number(process.env.PORT || 5000);

app.listen(PORT, () => {
  logger.info(\`LangChain server listening on port \${PORT}\`);
});
`
    );
  }

  return files;
}
