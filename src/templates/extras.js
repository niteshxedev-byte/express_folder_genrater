/**
 * Composable feature templates: Redis, Rate Limiting, Message Queues (BullMQ / RabbitMQ),
 * and AI Framework (LangChain.js) in both ESM JavaScript and TypeScript.
 */

export function buildRedisConfig(isTs) {
  if (isTs) {
    return `import Redis from 'ioredis';

export const redisClient = new Redis(process.env.REDIS_URL || 'redis://127.0.0.1:6379', {
  maxRetriesPerRequest: null,
});
`;
  }
  return `import Redis from 'ioredis';

export const redisClient = new Redis(process.env.REDIS_URL || 'redis://127.0.0.1:6379', {
  maxRetriesPerRequest: null,
});
`;
}

export function buildRateLimiterMiddleware(useRedis, isTs, redisImportPath) {
  if (useRedis) {
    if (isTs) {
      return `import rateLimit from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { redisClient } from '${redisImportPath}';

export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  store: new RedisStore({
    sendCommand: (...args: string[]) =>
      redisClient.call(...(args as [string, ...string[]])) as Promise<never>,
  }),
});
`;
    }
    return `import rateLimit from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { redisClient } from '${redisImportPath}.js';

const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  store: new RedisStore({
    sendCommand: (...args) => redisClient.call(...args),
  }),
});

export default apiRateLimiter;
`;
  }

  if (isTs) {
    return `import rateLimit from 'express-rate-limit';

console.info('Rate limiter using MemoryStore (single-instance)');

export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});
`;
  }
  return `import rateLimit from 'express-rate-limit';

console.info('Rate limiter using MemoryStore (single-instance)');

const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});

export default apiRateLimiter;
`;
}

export function buildQueueFiles(queue, isTs, base) {
  const ext = isTs ? 'ts' : 'js';
  const files = new Map();

  if (queue === 'bullmq') {
    files.set(
      `${base}queues/bullmq/queue.${ext}`,
      isTs
        ? `import { Queue } from 'bullmq';
import { redisClient } from '../../config/redis';

export const taskQueue = new Queue('tasks', { connection: redisClient });

export async function enqueueTask(name: string, payload: Record<string, unknown>) {
  return taskQueue.add(name, payload);
}
`
        : `import { Queue } from 'bullmq';
import { redisClient } from '../../config/redis.js';

export const taskQueue = new Queue('tasks', { connection: redisClient });

export async function enqueueTask(name, payload) {
  return taskQueue.add(name, payload);
}
`
    );

    files.set(
      `${base}queues/bullmq/worker.${ext}`,
      isTs
        ? `import { Worker } from 'bullmq';
import { redisClient } from '../../config/redis';

export const taskWorker = new Worker(
  'tasks',
  async (job) => {
    console.log('Processing job:', job.name, job.data);
  },
  { connection: redisClient }
);
`
        : `import { Worker } from 'bullmq';
import { redisClient } from '../../config/redis.js';

export const taskWorker = new Worker(
  'tasks',
  async (job) => {
    console.log('Processing job:', job.name, job.data);
  },
  { connection: redisClient }
);
`
    );
  } else if (queue === 'rabbitmq') {
    files.set(
      `${base}config/rabbitmq.${ext}`,
      isTs
        ? `import amqplib, { Channel, ChannelModel } from 'amqplib';

let connection: ChannelModel | null = null;
let channel: Channel | null = null;

export async function getRabbitChannel(): Promise<Channel> {
  if (channel) return channel;
  const url = process.env.AMQP_URL || 'amqp://127.0.0.1:5672';
  connection = await amqplib.connect(url);
  channel = await connection.createChannel();
  return channel;
}
`
        : `import amqplib from 'amqplib';

let connection = null;
let channel = null;

export async function getRabbitChannel() {
  if (channel) return channel;
  const url = process.env.AMQP_URL || 'amqp://127.0.0.1:5672';
  connection = await amqplib.connect(url);
  channel = await connection.createChannel();
  return channel;
}
`
    );

    files.set(
      `${base}queues/rabbitmq/consumer.${ext}`,
      isTs
        ? `import { getRabbitChannel } from '../../config/rabbitmq';

const QUEUE_NAME = 'tasks';

export async function publishTask(payload: Record<string, unknown>): Promise<void> {
  const ch = await getRabbitChannel();
  await ch.assertQueue(QUEUE_NAME, { durable: true });
  ch.sendToQueue(QUEUE_NAME, Buffer.from(JSON.stringify(payload)), { persistent: true });
}
`
        : `import { getRabbitChannel } from '../../config/rabbitmq.js';

const QUEUE_NAME = 'tasks';

export async function publishTask(payload) {
  const ch = await getRabbitChannel();
  await ch.assertQueue(QUEUE_NAME, { durable: true });
  ch.sendToQueue(QUEUE_NAME, Buffer.from(JSON.stringify(payload)), { persistent: true });
}
`
    );
  }

  return files;
}

export function buildAiFeatureFiles(ai, useRedis, isTs, base, isModular) {
  if (ai !== 'langchain') return new Map();
  const ext = isTs ? 'ts' : 'js';
  const files = new Map();

  // Always generate cache.js|ts: defaults to InMemoryCache, upgrades to RedisCache when Redis is enabled
  files.set(
    `${base}ai/config/cache.${ext}`,
    useRedis
      ? isTs
        ? `import { RedisCache } from '@langchain/community/caches/ioredis';
import { redisClient } from '../../config/redis';

export const llmCache = new RedisCache(redisClient, { ttl: 3600 });
`
        : `import { RedisCache } from '@langchain/community/caches/ioredis';
import { redisClient } from '../../config/redis.js';

export const llmCache = new RedisCache(redisClient, { ttl: 3600 });
`
      : isTs
        ? `import { InMemoryCache } from '@langchain/core/caches';

export const llmCache = new InMemoryCache();
`
        : `import { InMemoryCache } from '@langchain/core/caches';

export const llmCache = new InMemoryCache();
`
  );

  files.set(
    `${base}ai/config/model.${ext}`,
    isTs
      ? `import { ChatOpenAI } from '@langchain/openai';
import { llmCache } from './cache';

export const model = new ChatOpenAI({
  model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  temperature: 0,
  cache: llmCache,
});
`
      : `import { ChatOpenAI } from '@langchain/openai';
import { llmCache } from './cache.js';

export const model = new ChatOpenAI({
  model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  temperature: 0,
  cache: llmCache,
});
`
  );

  files.set(
    `${base}ai/tools/searchTool.${ext}`,
    isTs
      ? `import { tool } from '@langchain/core/tools';
import { z } from 'zod';

export const searchTool = tool(
  async ({ query }) => JSON.stringify({ query, results: [] }),
  {
    name: 'search_records',
    description: 'Search application records by keyword.',
    schema: z.object({
      query: z.string().min(1).describe('Search keyword'),
    }),
  }
);
`
      : `import { tool } from '@langchain/core/tools';
import { z } from 'zod';

export const searchTool = tool(
  async ({ query }) => JSON.stringify({ query, results: [] }),
  {
    name: 'search_records',
    description: 'Search application records by keyword.',
    schema: z.object({
      query: z.string().min(1).describe('Search keyword'),
    }),
  }
);
`
  );

  files.set(
    `${base}ai/tools/index.${ext}`,
    isTs
      ? `import { searchTool } from './searchTool';

export const tools = [searchTool];
`
      : `import { searchTool } from './searchTool.js';

export const tools = [searchTool];
`
  );

  files.set(
    `${base}ai/agents/assistantAgent.${ext}`,
    isTs
      ? `import { model } from '../config/model';
import { tools } from '../tools';

export const assistantAgent = model.bindTools(tools);
`
      : `import { model } from '../config/model.js';
import { tools } from '../tools/index.js';

export const assistantAgent = model.bindTools(tools);
`
  );

  const agentImport = isModular
    ? '../../ai/agents/assistantAgent'
    : '../ai/agents/assistantAgent';
  const controllerPath = isModular
    ? `${base}modules/ai/ai.controller.${ext}`
    : `${base}controllers/aiController.${ext}`;
  const routePath = isModular
    ? `${base}modules/ai/ai.routes.${ext}`
    : `${base}routes/aiRoutes.${ext}`;
  const ctrlImport = isModular ? './ai.controller' : '../controllers/aiController';

  files.set(
    controllerPath,
    isTs
      ? `import { NextFunction, Request, Response } from 'express';
import { assistantAgent } from '${agentImport}';

export async function askAgent(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (!prompt) {
      res.status(400).json({ success: false, message: 'prompt is required' });
      return;
    }
    const result = await assistantAgent.invoke(prompt);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}
`
      : `import { assistantAgent } from '${agentImport}.js';

async function askAgent(req, res, next) {
  try {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (!prompt) {
      return res.status(400).json({ success: false, message: 'prompt is required' });
    }
    const result = await assistantAgent.invoke(prompt);
    return res.json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

export default { askAgent };
`
  );

  files.set(
    routePath,
    isTs
      ? `import { Router } from 'express';
import { askAgent } from '${ctrlImport}';

const router = Router();
router.post('/', askAgent);

export default router;
`
      : `import express from 'express';
import aiController from '${ctrlImport}.js';

const router = express.Router();
router.post('/', aiController.askAgent);

export default router;
`
  );

  return files;
}
