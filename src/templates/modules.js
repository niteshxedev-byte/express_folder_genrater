/**
 * Build Mongoose model for User or Product/Activity.
 */
export function buildMongoModel(entityName, isTs) {
  if (isTs) {
    return `import mongoose, { Document, Schema } from 'mongoose';

export interface I${entityName} extends Document {
  name: string;
  description?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ${entityName.toLowerCase()}Schema = new Schema<I${entityName}>(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
  },
  { timestamps: true }
);

export const ${entityName} = mongoose.model<I${entityName}>('${entityName}', ${entityName.toLowerCase()}Schema);
`;
  }
  return `import mongoose from 'mongoose';

const ${entityName.toLowerCase()}Schema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
  },
  { timestamps: true }
);

export default mongoose.model('${entityName}', ${entityName.toLowerCase()}Schema);
`;
}

/**
 * Build SQL model (Sequelize) or placeholder for Knex/TypeORM.
 */
export function buildSqlModel(entityName, orm, isTs, configImportPath) {
  if (orm === 'sequelize') {
    if (isTs) {
      return `import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '${configImportPath}';

interface ${entityName}Attributes {
  id: number;
  name: string;
  email: string;
}

type ${entityName}CreationAttributes = Optional<${entityName}Attributes, 'id'>;

export class ${entityName}
  extends Model<${entityName}Attributes, ${entityName}CreationAttributes>
  implements ${entityName}Attributes
{
  declare id: number;
  declare name: string;
  declare email: string;
}

${entityName}.init(
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false },
    email: { type: DataTypes.STRING, allowNull: false, unique: true },
  },
  { sequelize, tableName: '${entityName.toLowerCase()}s' }
);
`;
    }
    return `import { DataTypes } from 'sequelize';
import { sequelize } from '${configImportPath}.js';

const ${entityName} = sequelize.define(
  '${entityName}',
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false },
    email: { type: DataTypes.STRING, allowNull: false, unique: true },
  },
  { tableName: '${entityName.toLowerCase()}s' }
);

export default ${entityName};
`;
  }

  if (isTs) {
    return `export interface ${entityName}Record {
  id: number;
  name: string;
  email: string;
}
`;
  }
  return `// Table definition for ${entityName} (managed via ${orm})\nexport const tableName = '${entityName.toLowerCase()}s';\n`;
}

/**
 * Build repository for MongoDB or SQL.
 */
export function buildRepository(kind, entityName, orm, isTs, modelOrConfigPath) {
  const lower = entityName.toLowerCase();

  if (kind === 'mongo') {
    if (isTs) {
      return `import { ${entityName}, I${entityName} } from '${modelOrConfigPath}';

export const ${lower}Repository = {
  async findAll(): Promise<I${entityName}[]> {
    return ${entityName}.find().lean();
  },
  async create(payload: Partial<I${entityName}>): Promise<I${entityName}> {
    return ${entityName}.create(payload);
  },
};
`;
    }
    return `import ${entityName} from '${modelOrConfigPath}.js';

const ${lower}Repository = {
  async findAll() {
    return ${entityName}.find().lean();
  },
  async create(payload) {
    return ${entityName}.create(payload);
  },
};

export default ${lower}Repository;
`;
  }

  // SQL repository
  if (orm === 'prisma') {
    if (isTs) {
      return `import { prisma } from '${modelOrConfigPath}';

export const ${lower}Repository = {
  async findAll() {
    return prisma.${lower}.findMany();
  },
  async create(payload: { name: string; email: string; password: string }) {
    return prisma.${lower}.create({ data: payload });
  },
};
`;
    }
    return `import { prisma } from '${modelOrConfigPath}.js';

const ${lower}Repository = {
  async findAll() {
    return prisma.${lower}.findMany();
  },
  async create(payload) {
    return prisma.${lower}.create({ data: payload });
  },
};

export default ${lower}Repository;
`;
  }

  if (orm === 'knex') {
    if (isTs) {
      return `import { db } from '${modelOrConfigPath}';

export const ${lower}Repository = {
  async findAll() {
    return db('${lower}s').select('*');
  },
  async create(payload: { name: string; email: string }) {
    return db('${lower}s').insert(payload).returning('*');
  },
};
`;
    }
    return `import { db } from '${modelOrConfigPath}.js';

const ${lower}Repository = {
  async findAll() {
    return db('${lower}s').select('*');
  },
  async create(payload) {
    return db('${lower}s').insert(payload).returning('*');
  },
};

export default ${lower}Repository;
`;
  }

  if (orm === 'typeorm') {
    if (isTs) {
      return `import { AppDataSource } from '${modelOrConfigPath}';

export const ${lower}Repository = {
  async findAll() {
    return AppDataSource.query('SELECT * FROM ${lower}s');
  },
  async create(payload: { name: string; email: string }) {
    return payload;
  },
};
`;
    }
    return `import { AppDataSource } from '${modelOrConfigPath}.js';

const ${lower}Repository = {
  async findAll() {
    return AppDataSource.query('SELECT * FROM ${lower}s');
  },
  async create(payload) {
    return payload;
  },
};

export default ${lower}Repository;
`;
  }

  // Sequelize
  if (isTs) {
    return `import { ${entityName} } from '${modelOrConfigPath}';

export const ${lower}Repository = {
  async findAll() {
    return ${entityName}.findAll();
  },
  async create(payload: { name: string; email: string }) {
    return ${entityName}.create(payload);
  },
};
`;
  }
  return `import ${entityName} from '${modelOrConfigPath}.js';

const ${lower}Repository = {
  async findAll() {
    return ${entityName}.findAll();
  },
  async create(payload) {
    return ${entityName}.create(payload);
  },
};

export default ${lower}Repository;
`;
}

export function buildService(entityName, isTs, repoImportPath) {
  const lower = entityName.toLowerCase();
  if (isTs) {
    return `import { ${lower}Repository } from '${repoImportPath}';

export const ${lower}Service = {
  async list() {
    return ${lower}Repository.findAll();
  },
  async create(data: Record<string, unknown>) {
    return ${lower}Repository.create(data as never);
  },
};
`;
  }
  return `import ${lower}Repository from '${repoImportPath}.js';

const ${lower}Service = {
  async list() {
    return ${lower}Repository.findAll();
  },
  async create(data) {
    return ${lower}Repository.create(data);
  },
};

export default ${lower}Service;
`;
}

export function buildController(entityName, isTs, serviceOrModelPath, useService) {
  const lower = entityName.toLowerCase();
  if (isTs) {
    const dep = useService ? `${lower}Service` : entityName;
    const listCall = useService ? `${lower}Service.list()` : `Promise.resolve([])`;
    const createCall = useService ? `${lower}Service.create(req.body)` : `Promise.resolve(req.body)`;
    return `import { Request, Response } from 'express';
${useService ? `import { ${dep} } from '${serviceOrModelPath}';\n` : ''}
export const ${lower}Controller = {
  async list(_req: Request, res: Response): Promise<void> {
    const items = await ${listCall};
    res.json({ success: true, data: items });
  },
  async create(req: Request, res: Response): Promise<void> {
    const created = await ${createCall};
    res.status(201).json({ success: true, data: created });
  },
};
`;
  }

  const importLine = useService
    ? `import ${lower}Service from '${serviceOrModelPath}.js';`
    : `// Direct controller (${entityName})`;
  const listExpr = useService ? `await ${lower}Service.list()` : '[]';
  const createExpr = useService ? `await ${lower}Service.create(req.body)` : 'req.body';

  return `${importLine}

async function list(_req, res, next) {
  try {
    const items = ${listExpr};
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const created = ${createExpr};
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

export default { list, create };
`;
}

export function buildRoutes(entityName, isTs, controllerImportPath) {
  const lower = entityName.toLowerCase();
  if (isTs) {
    return `import { Router } from 'express';
import { ${lower}Controller } from '${controllerImportPath}';

const router = Router();

router.get('/', ${lower}Controller.list);
router.post('/', ${lower}Controller.create);

export default router;
`;
  }
  return `import express from 'express';
import ${lower}Controller from '${controllerImportPath}.js';

const router = express.Router();

router.get('/', ${lower}Controller.list);
router.post('/', ${lower}Controller.create);

export default router;
`;
}

export function buildValidation(entityName, isTs) {
  if (isTs) {
    return `import { z } from 'zod';

export const create${entityName}Schema = z.object({
  name: z.string().min(1, 'Name is required'),
});
`;
  }
  return `import { z } from 'zod';

const create${entityName}Schema = z.object({
  name: z.string().min(1, 'Name is required'),
});

export { create${entityName}Schema };
`;
}

export function buildAppFile(opts, routeMounts) {
  const { structure, lang, rateLimit } = opts;
  const isTs = lang === 'ts';
  const isRootApp = structure === 'minimal';
  const errorMwPath = isRootApp ? null : './middlewares/errorMiddleware';
  const useRateLimit = Boolean(rateLimit || structure === 'production');

  if (isTs) {
    const imports = [
      `import express from 'express';`,
      `import cors from 'cors';`,
      `import helmet from 'helmet';`,
      `import morgan from 'morgan';`,
      ...(structure === 'production' ? [`import compression from 'compression';`] : []),
      ...(useRateLimit ? [`import { apiRateLimiter } from './middlewares/rateLimiter';`] : []),
      ...routeMounts.map((m) => `import ${m.varName} from '${m.importPath}';`),
      ...(errorMwPath ? [`import { errorMiddleware } from './middlewares/error.middleware';`] : []),
    ];

    const middlewares = [
      `app.use(helmet());`,
      `app.use(cors());`,
      `app.use(morgan('dev'));`,
      `app.use(express.json());`,
      ...(structure === 'production' ? [`app.use(compression());`] : []),
      ...(useRateLimit ? [`app.use('/api', apiRateLimiter);`] : []),
    ];

    return `${imports.join('\n')}

const app = express();

${middlewares.join('\n')}

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

${routeMounts.map((m) => `app.use('${m.mountPath}', ${m.varName});`).join('\n')}

${errorMwPath ? 'app.use(errorMiddleware);' : ''}

export default app;
`;
  }

  const imports = [
    `import express from 'express';`,
    `import cors from 'cors';`,
    `import helmet from 'helmet';`,
    `import morgan from 'morgan';`,
    ...(structure === 'production' ? [`import compression from 'compression';`] : []),
    ...(useRateLimit ? [`import apiRateLimiter from './middlewares/rateLimiter.js';`] : []),
    ...routeMounts.map((m) => `import ${m.varName} from '${m.importPath}.js';`),
    ...(errorMwPath ? [`import errorMiddleware from '${errorMwPath}.js';`] : []),
  ];

  const middlewares = [
    `app.use(helmet());`,
    `app.use(cors());`,
    `app.use(morgan('dev'));`,
    `app.use(express.json());`,
    ...(structure === 'production' ? [`app.use(compression());`] : []),
    ...(useRateLimit ? [`app.use('/api', apiRateLimiter);`] : []),
  ];

  return `${imports.join('\n')}

const app = express();

${middlewares.join('\n')}

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

${routeMounts.map((m) => `app.use('${m.mountPath}', ${m.varName});`).join('\n')}

${errorMwPath ? 'app.use(errorMiddleware);' : ''}

export default app;
`;
}

export function buildServerFile(opts) {
  const { db, structure, lang } = opts;
  const isTs = lang === 'ts';
  const usesMongo = db === 'mongo' || db === 'both';
  const usesSql = db === 'sql' || db === 'both';
  const isMinimal = structure === 'minimal';
  const prefix = isTs ? '.' : isMinimal ? '.' : './src';

  if (isTs) {
    const dbImports = [
      ...(usesMongo ? [`import { connectMongo } from './config/mongo';`] : []),
      ...(usesSql ? [`import { connectSql } from './config/sql';`] : []),
    ];
    const connects = [
      ...(usesMongo ? [`  await connectMongo();`] : []),
      ...(usesSql ? [`  await connectSql();`] : []),
    ];

    return `import dotenv from 'dotenv';
dotenv.config();

import app from './app';
${dbImports.join('\n')}

const PORT = Number(process.env.PORT || 5000);

async function bootstrap(): Promise<void> {
${connects.join('\n')}
  app.listen(PORT, () => {
    console.log(\`Server running on port \${PORT}\`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
`;
  }

  const dbImports = [];
  const connects = [];

  if (db === 'mongo') {
    dbImports.push(`import connectMongo from '${prefix}/config/db.js';`);
    connects.push(`  await connectMongo();`);
  } else if (db === 'sql') {
    dbImports.push(`import { connectSql } from '${prefix}/config/db.js';`);
    connects.push(`  await connectSql();`);
  } else if (db === 'both') {
    dbImports.push(`import connectMongo from '${prefix}/config/mongo.js';`);
    dbImports.push(`import { connectSql } from '${prefix}/config/sql.js';`);
    connects.push(`  await connectMongo();`);
    connects.push(`  await connectSql();`);
  }

  return `import 'dotenv/config';

import app from '${prefix}/app.js';
${dbImports.join('\n')}

const PORT = Number(process.env.PORT || 5000);

async function bootstrap() {
${connects.join('\n')}
  app.listen(PORT, () => {
    console.log(\`Server running on port \${PORT}\`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
`;
}
