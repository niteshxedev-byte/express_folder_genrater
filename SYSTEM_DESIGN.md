# `express_folder_genrater` — System Design

## 1. Overview

`express_folder_genrater` is a zero-dependency Node.js CLI and programmatic scaffolding package (ESM, Node `>= 18`) that generates composable Express + Node.js and TypeScript backends with:

- **Folder Structures**: Minimal, Standard MVC, Layered, Modular, Production
- **Languages**: JavaScript (ESM `import`/`export`) & TypeScript
- **Databases**: No DB (`none`), MongoDB (`mongo`), SQL (`sql`), or Both (`both`)
- **Infrastructure**: Redis (`ioredis`), Rate Limiting, Message Queues (`BullMQ` / `RabbitMQ`)
- **AI Framework**: LangChain.js (agents, Zod tools, `InMemoryCache` / `RedisCache`, `/api/ai`)
- **Chat Memory**: Optional persistent chat history (`--memory` / `--no-memory`)

---

## 2. Package Architecture & File Responsibilities

```text
npm_package/
├── bin/
│   └── cli.js                  # CLI entrypoint (flag parsing + 8-step Vite-style flow)
├── src/
│   ├── index.js                # Public programmatic API exports
│   ├── constants.js            # Supported stacks, DBs, structures, ORMs, dialects, queues, AI
│   ├── prompts.js              # Zero-dependency ANSI arrow-key & text prompts
│   ├── generator.js            # Option validation, implied-flag rules, disk writer
│   └── templates/
│       ├── common.js           # Shared configs, package.json, .env, middlewares
│       ├── database.js         # MongoDB & SQL (Sequelize / Prisma / Knex / TypeORM)
│       ├── modules.js          # Express models, repos, services, controllers, routes, app, server
│       ├── extras.js           # Composable Redis, Rate Limiter, BullMQ/RabbitMQ, LangChain AI
│       └── langchain.js        # Standalone LangChain.js preset (--stack langchain)
├── tests/
│   └── generator.test.js       # Automated unit + CLI integration tests (node:test)
├── package.json                # ESM package metadata, bin, exports, test script
├── README.md                   # Usage documentation
├── SYSTEM_DESIGN.md            # This system design document
└── .gitignore                  # Ignores node_modules/, test/, .env, logs
```

---

## 3. Supported Options Matrix

### Core Options

| Flag | Values | Default | Notes |
| --- | --- | --- | --- |
| `--structure` | `minimal` \| `mvc` \| `layered` \| `modular` \| `production` | `layered` | Express project layout |
| `--lang` | `js` \| `ts` | `js` | `js` uses ESM (`"type": "module"`) |
| `--db` | `none` \| `mongo` \| `sql` \| `both` | `mongo` | `none` skips DB setup |
| `--orm` | `sequelize` \| `prisma` \| `knex` \| `typeorm` | `sequelize` (`prisma` for `langchain` preset) | Supported in both Express & LangChain |
| `--dialect` | `postgres` \| `mysql` \| `sqlite` | `postgres` | SQL dialect |
| `--stack` | `express` \| `langchain` | `express` | `express` (composable) or `langchain` (preset) |

### Composable Infrastructure & AI Flags

| Flag | Values | Default | Notes |
| --- | --- | --- | --- |
| `--redis` | boolean | `false` | Adds `ioredis` (`src/config/redis`) + `REDIS_URL` |
| `--rate-limit` | boolean | `false` | Adds `express-rate-limit` (`RedisStore` if Redis, else `MemoryStore`) |
| `--queue` | `none` \| `bullmq` \| `rabbitmq` | `none` | `bullmq` implies `--redis`; `rabbitmq` uses `amqplib` + `AMQP_URL` |
| `--ai` | `none` \| `langchain` | `none` | Adds `src/ai/` + `/api/ai` endpoint |
| `--memory` / `--no-memory` | boolean | See below | Optional chat history persistence |

#### `--memory` Defaults
- `--stack langchain` → `false`
- `--stack express` (no `--ai`) → `true`
- `--stack express --ai langchain` → `false`

#### Implied & Guard Rules (`normalizeOptions`)
- `--queue bullmq` → implicitly sets `redis = true` (`_autoRedisFromQueue = true`)
- `--stack langchain` → always emits `app.ts` / `server.ts` (`POST /api/agent`), so `--rate-limit` works; rejected only if `--no-server` is explicitly passed with `--rate-limit`

---

## 4. Interactive CLI Flow (Vite-Style, 8 Steps)

When invoked without flags in a TTY (`node bin/cli.js` or `express_folder_genrater`):

1. **Project name** — Text input (default: `express-app`; `langchain-app` for preset)
2. **Folder structure** — `Minimal` | `Standard MVC` | `Layered` | `Modular` | `Production`
3. **Language** — `JavaScript (ESM)` | `TypeScript`
4. **Database** — `No DB` | `MongoDB` | `SQL` | `Both (MongoDB + SQL)` *(prompts for SQL ORM & Dialect if `SQL` or `Both`)*
5. **Redis** — `No` | `Yes` (`ioredis`)
6. **Rate limiting** — `No` | `Yes` (`express-rate-limit` + optional `RedisStore`)
7. **Message queue** — `None` | `BullMQ (Redis)` | `RabbitMQ (amqplib)`
8. **AI framework** — `None` | `LangChain.js` (agents, Zod tools, `/api/ai`)

> **Note:** When `--stack langchain` is used via CLI, it prints: `"Generating standalone LangChain preset (no Express domain routes)"`.

**Implementation (`src/prompts.js`)**:
- Uses Node.js `readline.emitKeypressEvents` + `stdin.setRawMode(true)`
- Supports `↑`/`↓` or `k`/`j` keys, `Enter` to confirm, `Ctrl+C` to cancel cleanly
- Falls back to numbered selection when `stdin` is not a raw TTY

---

## 5. Generation Pipeline

```text
CLI (bin/cli.js) or Programmatic Call (src/index.js)
        │
        ▼
normalizeOptions(rawOptions)           [src/generator.js]
  - Applies defaults, validates enums, enforces implied-flag & guard rules
        │
        ▼
buildProjectFiles(opts)                [src/generator.js]
  - Composes core Express structure + DB + Redis + Rate Limit + Queue + AI
  - (Or routes to buildLangChainFiles(opts) if stack === 'langchain')
  - Returns in-memory Map<relativePath, fileContent>
        │
        ▼
generateProject(opts)                  [src/generator.js]
  - Resolves targetDir
  - Creates parent directories recursively
  - Writes all files to disk and returns { targetDir, options, fileCount, files }
```

---

## 6. Generated Unified Architecture (Full Composable Example)

```text
my-app/
├── src/
│   ├── config/
│   │   ├── mongo.js|ts                  # Mongoose connection
│   │   ├── sql.js|ts                    # Sequelize / Prisma / Knex / TypeORM
│   │   ├── redis.js|ts                  # ioredis client (if Redis or BullMQ)
│   │   └── rabbitmq.js|ts               # amqplib channel (if RabbitMQ)
│   ├── ai/                              # (always if --ai langchain)
│   │   ├── config/
│   │   │   ├── cache.js|ts              # InMemoryCache (upgrades to RedisCache if --redis)
│   │   │   └── model.js|ts              # ChatOpenAI wired with cache
│   │   ├── tools/
│   │   │   ├── index.js|ts
│   │   │   └── searchTool.js|ts         # Zod-validated domain query tool (stub if db=none)
│   │   └── agents/
│   │       └── assistantAgent.js|ts     # model.bindTools(tools)
│   ├── queues/
│   │   ├── bullmq/                      # (if --queue bullmq)
│   │   │   ├── queue.js|ts
│   │   │   └── worker.js|ts
│   │   └── rabbitmq/                    # (if --queue rabbitmq)
│   │       └── consumer.js|ts
│   ├── modules/ai/ (modular/prod) OR controllers/aiController + routes/aiRoutes
│   ├── controllers/ | modules/          # Domain controllers
│   ├── services/                        # Business logic
│   ├── repositories/                    # Per-DB data access (mongo/ and sql/)
│   ├── models/                          # Mongoose schemas & SQL models
│   ├── routes/                          # Domain routes + /api/ai
│   ├── middlewares/
│   │   ├── authMiddleware.js|ts
│   │   ├── errorMiddleware.js|ts
│   │   └── rateLimiter.js|ts            # express-rate-limit (+ RedisStore or MemoryStore log)
│   ├── utils/                           # ApiError, asyncHandler
│   └── app.js|ts                        # Express setup, middlewares, route mounts
├── server.js (or src/server.ts)         # Loads .env, connects DBs, app.listen()
├── .env & .env.example
├── .gitignore
└── package.json                         # ESM ("type": "module") or TypeScript
```

---

## 7. Key Design & Security Decisions

- **Zero External Runtime Dependencies**: Uses only Node.js built-ins (`node:fs/promises`, `node:path`, `node:util`, `node:readline`, `node:process`), eliminating supply-chain/CVE overhead.
- **Clean Separation of Concerns**: `server.js`/`ts` only handles bootstrap and port binding; `app.js`/`ts` wires middleware and routes; repositories isolate MongoDB from SQL; AI cache imports the single shared `redisClient` from `config/redis`.
- **Safe Environment Handling**: Generated `.env.example` includes `OPENAI_API_KEY`, `REDIS_URL`, and `AMQP_URL` only when the corresponding feature is enabled, with `.env` listed in `.gitignore`.
- **Express Security Defaults**: All Express apps include `helmet`, `cors`, `morgan`, and centralized `errorMiddleware`; `rateLimiter` logs when falling back to `MemoryStore` (single-instance).

---

## 8. Verification & Testing

- **Automated Suite** (`npm test` → `node --test tests/*.test.js`, **16/16 passing**):
  1. All DB × Structure combinations for Express (ESM `"type": "module"`, `import`)
  2. All SQL ORMs and TypeScript generation
  3. Invalid option rejection
  4. CLI disk generation + `node --check` syntax validation
  5. TypeScript production project generation
  6. Standalone LangChain.js preset across `mongo`, `sql`, `both`, and `fullstack+redis`
  7. Composable Express + Redis + Rate Limiting + BullMQ/RabbitMQ + LangChain AI
  8. `queue=bullmq` implicitly sets `redis=true` (`_autoRedisFromQueue`)
  9. `--ai langchain` without `--redis` emits `ai/config/cache.ts` with `InMemoryCache`
  10. `--ai langchain --redis` upgrades `ai/config/cache.ts` to `RedisCache`
  11. `.env.example` includes `OPENAI_API_KEY` when `ai=langchain`
  12. `AMQP_URL` included only when `queue=rabbitmq`
  13. `langchain` preset + `rate-limit` emits `rateLimiter.ts` and `app.ts` (rejects only with `--no-server`)
  14. All SQL ORMs (`sequelize`, `prisma`, `knex`, `typeorm`) work in both `express` and `langchain`
  15. `db=none` skips DB configs and dependencies so users can bring their own DB
  16. `--memory` defaults (`false` for `langchain` preset and `--ai langchain`, `true` for plain Express)
- **PTY Interactive Verification**: Tests real terminal arrow-key navigation across the 8-step interactive flow.
