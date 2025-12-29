# Auto-Claude Server

Headless server runtime for Auto-Claude VPS deployment.

## Features

- **REST API** - Remote control of task execution
- **WebSocket** - Real-time task progress updates
- **Provider Fallback** - Automatic switch between Claude, OpenRouter, Ollama
- **Slack Integration** - Notifications and commands
- **Task Queue** - Redis-backed job queue (BullMQ)

## Quick Start

### Development

```bash
# Install dependencies
pnpm install

# Start in development mode
pnpm dev
```

### Production (Docker)

```bash
# Copy environment file
cp .env.example .env
# Edit .env with your API keys

# Start all services
docker-compose up -d

# View logs
docker-compose logs -f auto-claude-server

# Pull and run Ollama models
docker-compose exec ollama ollama pull deepseek-coder-v2:16b
docker-compose exec ollama ollama pull nomic-embed-text
```

## API Endpoints

### Health Check
```
GET /health
```
Returns server status and provider availability.

### Provider Status
```
GET /api/providers
```
Returns current health status of all LLM providers.

### Tasks
```
GET /api/tasks          # List all tasks
POST /api/tasks         # Create new task
POST /api/tasks/:id/stop  # Stop a running task
```

## WebSocket Events

Connect to `ws://localhost:3000` and subscribe to task updates:

```javascript
socket.emit('subscribe:task', taskId);
socket.on('task:progress', ({ taskId, progress }) => { ... });
socket.on('task:complete', ({ taskId, result }) => { ... });
socket.on('task:error', ({ taskId, error }) => { ... });
```

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | 3000 |
| `ANTHROPIC_API_KEY` | Claude API key | - |
| `OPENROUTER_API_KEY` | OpenRouter API key | - |
| `OLLAMA_BASE_URL` | Ollama server URL | http://localhost:11434 |
| `PROVIDER_FALLBACK_ORDER` | Fallback order | claude,openrouter,ollama |
| `SLACK_BOT_TOKEN` | Slack bot token | - |
| `SLACK_CHANNEL` | Slack channel | #auto-claude |
| `REDIS_URL` | Redis connection URL | redis://localhost:6379 |

## Slack Commands

Once integrated with Slack:

- `/auto-claude status` - Get current status
- `/auto-claude start <spec-id>` - Start a task
- `/auto-claude stop <task-id>` - Stop a running task
- `/auto-claude approve <task-id>` - Approve pending review
- `/auto-claude reject <task-id>` - Reject with feedback

## Architecture

```
apps/server/
├── src/
│   ├── index.ts              # Entry point
│   ├── server.ts             # Express + Socket.IO server
│   ├── lib/
│   │   └── logger.ts         # Winston logger
│   ├── services/
│   │   ├── provider-health.ts  # LLM provider monitoring
│   │   └── task-queue.ts       # Task queue management
│   └── notifiers/
│       └── slack.ts          # Slack notifications
├── Dockerfile
├── docker-compose.yml
└── package.json
```

## License

MIT
