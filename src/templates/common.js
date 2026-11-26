import { DIALECT_PORTS, DIALECT_PROTOCOLS, ORM_PACKAGES } from '../constants.js';

/**
 * Build package.json content for the generated project.
 */
export function buildPackageJson(opts) {
  const { name, db, structure, orm, dialect, lang, redis, rateLimit, queue, ai } = opts;
  const isTs = lang === 'ts';
  const usesMongo = db === 'mongo' || db === 'both';
  const usesSql = db === 'sql' || db === 'both';
  const usesRedis = Boolean(redis || queue === 'bullmq');
  const usesRateLimit = Boolean(rateLimit || structure === 'production');

  const dependencies = {
    express: '^4.21.1',
    dotenv: '^16.4.5',
    cors: '^2.8.5',
    helmet: '^8.0.0',
    morgan: '^1.10.0',
  };

  if (structure !== 'minimal') {
    dependencies.bcryptjs = '^2.4.3';
    dependencies.jsonwebtoken = '^9.0.2';
    dependencies['cookie-parser'] = '^1.4.7';
  }

  if (['layered', 'modular', 'production'].includes(structure) || ai === 'langchain') {
    dependencies.zod = '^3.23.8';
  }

  if (structure === 'production') {
    dependencies.compression = '^1.7.5';
    dependencies.winston = '^3.17.0';
  }

  if (usesRedis) {
    dependencies.ioredis = '^5.4.1';
  }

  if (usesRateLimit) {
    dependencies['express-rate-limit'] = '^7.4.1';
    if (usesRedis) {
      dependencies['rate-limit-redis'] = '^4.2.0';
    }
  }

  if (queue === 'bullmq') {
    dependencies.bullmq = '^5.34.3';
  } else if (queue === 'rabbitmq') {
    dependencies.amqplib = '^0.10.5';
  }

  if (ai === 'langchain') {
    dependencies.langchain = '^0.3.6';
    dependencies['@langchain/core'] = '^0.3.18';
    dependencies['@langchain/openai'] = '^0.3.14';
    dependencies['@langchain/community'] = '^0.3.16';
    if (usesRedis) {
      dependencies['@langchain/redis'] = '^0.1.1';
    }
  }

  if (usesMongo) {
    dependencies.mongoose = '^8.8.1';
  }

  const devDependencies = {
    nodemon: '^3.1.7',
  };

  if (usesSql) {
    const ormSpec = ORM_PACKAGES[orm];
    Object.assign(dependencies, ormSpec.deps, ormSpec.drivers[dialect]);
    Object.assign(devDependencies, ormSpec.devDeps);
  }

  if (structure === 'production') {
    devDependencies.jest = '^29.7.0';
    devDependencies.supertest = '^7.0.0';
  }

  if (isTs) {
    Object.assign(devDependencies, {
      typescript: '^5.6.3',
      'ts-node-dev': '^2.0.0',
      '@types/node': '^22.9.0',
      '@types/express': '^5.0.0',
      '@types/cors': '^2.8.17',
      '@types/morgan': '^1.9.9',
    });
    if (structure !== 'minimal') {
      devDependencies['@types/bcryptjs'] = '^2.4.6';
      devDependencies['@types/jsonwebtoken'] = '^9.0.7';
      devDependencies['@types/cookie-parser'] = '^1.4.7';
    }
    if (structure === 'production') {
      devDependencies['@types/compression'] = '^1.7.5';
      devDependencies['@types/jest'] = '^29.5.14';
      devDependencies['@types/supertest'] = '^6.0.2';
    }
  }

  const entryFile = isTs
    ? 'dist/server.js'
    : structure === 'minimal' || structure !== 'minimal'
      ? 'server.js'
      : 'server.js';

  const scripts = isTs
    ? {
        dev: 'ts-node-dev --respawn --transpile-only src/server.ts',
        build: 'tsc',
        start: 'node dist/server.js',
      }
    : {
        dev: 'nodemon server.js',
        start: 'node server.js',
      };

  if (usesSql && orm === 'prisma') {
    scripts['prisma:generate'] = 'prisma generate';
    scripts['prisma:migrate'] = 'prisma migrate dev';
  }

  if (structure === 'production') {
    scripts.test = 'jest';
  }

  return JSON.stringify(
    {
      name,
      version: '1.0.0',
      private: true,
      ...(isTs ? {} : { type: 'module' }),
      description: `Express + ${db.toUpperCase()} API (${structure} structure)`,
      main: entryFile,
      scripts,
      dependencies,
      devDependencies,
    },
    null,
    2
  ) + '\n';
}

/**
 * Build .env and .env.example content.
 */
export function buildEnvFile(opts, isExample = false) {
  const { name, db, dialect, redis, queue, ai } = opts;
  const usesMongo = db === 'mongo' || db === 'both';
  const usesSql = db === 'sql' || db === 'both';
  const usesRedis = Boolean(redis || queue === 'bullmq');

  const lines = [
    'NODE_ENV=development',
    'PORT=5000',
    `JWT_SECRET=${isExample ? 'replace_with_a_strong_secret' : 'dev_jwt_secret_change_in_production'}`,
    'JWT_EXPIRES_IN=7d',
  ];

  if (usesRedis) {
    lines.push('REDIS_URL=redis://127.0.0.1:6379');
  }
  if (queue === 'rabbitmq') {
    lines.push('AMQP_URL=amqp://127.0.0.1:5672');
  }
  if (ai === 'langchain') {
    lines.push(`OPENAI_API_KEY=${isExample ? 'sk-your-openai-api-key' : 'sk-replace-me'}`);
    lines.push('OPENAI_MODEL=gpt-4o-mini');
  }

  if (usesMongo) {
    lines.push(`MONGO_URI=mongodb://127.0.0.1:27017/${name.replace(/[^a-zA-Z0-9_-]/g, '_')}`);
  }

  if (usesSql) {
    const dbName = name.replace(/[^a-zA-Z0-9_]/g, '_');
    const port = DIALECT_PORTS[dialect];
    const protocol = DIALECT_PROTOCOLS[dialect];
    const databaseUrl =
      dialect === 'sqlite'
        ? 'file:./dev.db'
        : `${protocol}://postgres:${isExample ? 'password' : 'postgres'}@127.0.0.1:${port}/${dbName}`;

    lines.push(`SQL_DIALECT=${dialect}`);
    lines.push(`SQL_HOST=127.0.0.1`);
    if (port) lines.push(`SQL_PORT=${port}`);
    lines.push(`SQL_DB=${dbName}`);
    lines.push(`SQL_USER=${dialect === 'mysql' ? 'root' : 'postgres'}`);
    lines.push(`SQL_PASS=${isExample ? 'your_password' : 'postgres'}`);
    lines.push(`DATABASE_URL=${databaseUrl}`);
  }

  return lines.join('\n') + '\n';
}

export function buildGitignore() {
  return [
    'node_modules/',
    'dist/',
    '.env',
    '*.log',
    '*.db',
    'coverage/',
    '.DS_Store',
    '',
  ].join('\n');
}

export function buildTsConfig() {
  return (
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
          experimentalDecorators: true,
          emitDecoratorMetadata: true,
        },
        include: ['src/**/*'],
        exclude: ['node_modules', 'dist'],
      },
      null,
      2
    ) + '\n'
  );
}

export function buildNodemonJson(isTs) {
  return (
    JSON.stringify(
      isTs
        ? {
            watch: ['src'],
            ext: 'ts,json',
            ignore: ['src/**/*.test.ts'],
            exec: 'ts-node-dev --respawn --transpile-only src/server.ts',
          }
        : {
            watch: ['src', 'server.js'],
            ext: 'js,json',
            ignore: ['**/*.test.js'],
          },
      null,
      2
    ) + '\n'
  );
}

export function buildApiError(isTs) {
  if (isTs) {
    return `export class ApiError extends Error {
  statusCode: number;
  details?: unknown;

  constructor(statusCode: number, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }
}
`;
  }
  return `class ApiError extends Error {
  constructor(statusCode, message, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }
}

export default ApiError;
`;
}

export function buildApiResponse(isTs) {
  if (isTs) {
    return `export class ApiResponse<T = unknown> {
  success: boolean;
  statusCode: number;
  message: string;
  data: T;

  constructor(statusCode: number, data: T, message = 'Success') {
    this.success = statusCode < 400;
    this.statusCode = statusCode;
    this.message = message;
    this.data = data;
  }
}
`;
  }
  return `class ApiResponse {
  constructor(statusCode, data, message = 'Success') {
    this.success = statusCode < 400;
    this.statusCode = statusCode;
    this.message = message;
    this.data = data;
  }
}

export default ApiResponse;
`;
}

export function buildAsyncHandler(isTs) {
  if (isTs) {
    return `import { NextFunction, Request, RequestHandler, Response } from 'express';

export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
`;
  }
  return `const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

export default asyncHandler;
`;
}

export function buildAuthMiddleware(isTs) {
  if (isTs) {
    return `import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';

export interface AuthRequest extends Request {
  user?: string | jwt.JwtPayload;
}

export function authMiddleware(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }

  const token = authHeader.split(' ')[1];
  try {
    const secret = process.env.JWT_SECRET || 'dev_jwt_secret_change_in_production';
    req.user = jwt.verify(token, secret);
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Invalid or expired token' });
  }
}
`;
  }
  return `import jwt from 'jsonwebtoken';

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Unauthorized' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const secret = process.env.JWT_SECRET || 'dev_jwt_secret_change_in_production';
    req.user = jwt.verify(token, secret);
    return next();
  } catch {
    return res.status(401).json({ success: false, message: 'Invalid or expired token' });
  }
}

export default authMiddleware;
`;
}

export function buildErrorMiddleware(isTs) {
  if (isTs) {
    return `import { NextFunction, Request, Response } from 'express';

interface HttpError extends Error {
  statusCode?: number;
  details?: unknown;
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
    ...(err.details ? { details: err.details } : {}),
  });
}
`;
  }
  return `function errorMiddleware(err, _req, res, _next) {
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    success: false,
    message: err.message || 'Internal server error',
    ...(err.details ? { details: err.details } : {}),
  });
}

export default errorMiddleware;
`;
}

export function buildValidateMiddleware(isTs) {
  if (isTs) {
    return `import { NextFunction, Request, Response } from 'express';
import { ZodSchema } from 'zod';

export function validateMiddleware(schema: ZodSchema) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: result.error.flatten(),
      });
      return;
    }
    req.body = result.data;
    next();
  };
}
`;
  }
  return `function validateMiddleware(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: result.error.flatten(),
      });
    }
    req.body = result.data;
    return next();
  };
}

export default validateMiddleware;
`;
}

export function buildRateLimiter(isTs) {
  if (isTs) {
    return `import rateLimit from 'express-rate-limit';

export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});
`;
  }
  return `import rateLimit from 'express-rate-limit';

const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});

export default apiRateLimiter;
`;
}

export function buildLogger(isTs) {
  if (isTs) {
    return `import winston from 'winston';

export const logger = winston.createLogger({
  level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
  format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
  transports: [new winston.transports.Console()],
});
`;
  }
  return `import winston from 'winston';

const logger = winston.createLogger({
  level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
  format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
  transports: [new winston.transports.Console()],
});

export default logger;
`;
}
