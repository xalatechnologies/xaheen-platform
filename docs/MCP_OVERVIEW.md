# XAHEEN MCP Server Overview

**Last Updated:** December 29, 2025

## What is MCP?

**MCP (Model Context Protocol)** is a standardized protocol that allows AI
agents to discover and invoke tools exposed by XAHEEN. It transforms XAHEEN from
a standalone desktop tool into an **AI orchestration hub**.

```
┌─────────────────────┐      ┌──────────────────┐      ┌─────────────────┐
│  AI Agents          │      │  XAHEEN MCP      │      │  XAHEEN Core    │
│  (Claude, Cursor,   │ ───▶ │  Server          │ ───▶ │  ├── Supabase   │
│   GPT, Custom)      │      │  (JSON-RPC 2.0)  │      │  └── Graphiti   │
└─────────────────────┘      └──────────────────┘      └─────────────────┘
```

## Quick Start

### 1. Start the Server

```bash
cd /Volumes/Laravel/Xaheen/xaheen-mcp

# Install dependencies
npm install

# Start development server
npm run dev

# Server runs on http://localhost:3100
```

### 2. Connect Your AI Agent

#### Claude Desktop

```json
// ~/Library/Application Support/Claude/claude_desktop_config.json
{
    "mcpServers": {
        "xaheen": {
            "url": "http://localhost:3100",
            "transport": "http"
        }
    }
}
```

#### Cursor / VS Code

```json
// .vscode/settings.json or Cursor settings
{
    "mcp.servers": [
        {
            "name": "xaheen",
            "url": "http://localhost:3100"
        }
    ]
}
```

### 3. Test with cURL

```bash
# Health check
curl http://localhost:3100/health

# List all available tools
curl -X POST http://localhost:3100 \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

## Available Tools

### 🧠 Knowledge Base (3 tools)

| Tool               | Description                               |
| ------------------ | ----------------------------------------- |
| `searchKnowledge`  | Semantic search across the knowledge base |
| `getKnowledgeItem` | Retrieve a specific knowledge item by ID  |
| `addKnowledge`     | Add new entries to the knowledge base     |

**Example:**

```bash
curl -X POST http://localhost:3100 \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "searchKnowledge",
      "arguments": { "query": "authentication", "maxResults": 5 }
    }
  }'
```

### 📋 PRD Generation (3 tools)

| Tool        | Description                              |
| ----------- | ---------------------------------------- |
| `createPRD` | Generate a Product Requirements Document |
| `updatePRD` | Update sections of an existing PRD       |
| `fetchPRD`  | Retrieve a PRD by ID                     |

**Example:**

```bash
curl -X POST http://localhost:3100 \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "createPRD",
      "arguments": {
        "title": "User Auth System",
        "userStory": "As a user I want to log in securely"
      }
    }
  }'
```

### ⚡ XAHEEN Platform (6 tools)

| Tool                    | Description                               |
| ----------------------- | ----------------------------------------- |
| `createSpec`            | Create a new spec from a task description |
| `listSpecs`             | List all specs in a project               |
| `executeBuild`          | Execute a build for a spec                |
| `runQAValidation`       | Run QA validation on a spec               |
| `generateRetrospective` | Generate retrospective from execution     |
| `queryMemory`           | Query Graphiti knowledge graph            |

**Example - Create and Build:**

```bash
# Step 1: Create spec
curl -X POST http://localhost:3100 \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "createSpec",
      "arguments": {
        "projectId": "my-project",
        "taskDescription": "Add OAuth 2.0 login"
      }
    }
  }'

# Step 2: Execute build
curl -X POST http://localhost:3100 \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc": "2.0",
    "id": 2,
    "method": "tools/call",
    "params": {
      "name": "executeBuild",
      "arguments": { "specId": "001-feature", "projectId": "my-project" }
    }
  }'
```

### 🗺️ Roadmap Management (5 tools)

| Tool             | Description                       |
| ---------------- | --------------------------------- |
| `buildRoadmap`   | Create a new project roadmap      |
| `addRoadmapItem` | Add phases and milestones         |
| `addTask`        | Add tasks to roadmap items        |
| `updateTask`     | Update task status and progress   |
| `getRoadmap`     | Get roadmap with progress metrics |

### 🧪 Testing (4 tools)

| Tool             | Description                           |
| ---------------- | ------------------------------------- |
| `executeTests`   | Run test suites                       |
| `getTestResults` | Retrieve test execution results       |
| `triageTests`    | Analyze and triage test failures      |
| `generateTests`  | Generate test cases from requirements |

## SDKs

### TypeScript SDK

```typescript
import { XaheenAgentSDK } from "./src/sdk";

const sdk = new XaheenAgentSDK({ baseUrl: "http://localhost:3100" });
await sdk.init({ name: "MyAgent", version: "1.0" });

// Create spec
const spec = await sdk.createSpec("project-id", "Add feature");

// Search knowledge
const results = await sdk.searchKnowledge("authentication");
```

### Python SDK

```python
from xaheen_mcp import XaheenMCP

mcp = XaheenMCP("http://localhost:3100")
await mcp.initialize()

# Create spec
spec = await mcp.create_spec("project-id", "Add feature")

# Search knowledge
results = await mcp.search_knowledge("authentication")
```

## Environment Variables

Create `.env` file in xaheen-mcp:

```bash
# Server
NODE_ENV=production
MCP_PORT=3100
MCP_HOST=0.0.0.0

# Authentication
AUTH_ENABLED=true
MASTER_API_KEY=your_secure_api_key

# Supabase
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_SERVICE_KEY=your_service_key

# XAHEEN API (if deploying separately)
XAHEEN_API_URL=http://localhost:8000
```

## Deployment

### Local Development

```bash
npm run dev
```

### Docker

```bash
docker compose up -d
```

### VPS (72.62.146.123)

```bash
# From xaheen-platform
./docs/deploy/deploy-xaheen.sh
```

**Production URLs:**

- MCP Server: `http://72.62.146.123:3100`
- Web App: `http://72.62.146.123:5174`
- API: `http://72.62.146.123:8000`

## Project Structure

```
xaheen-mcp/
├── src/
│   ├── handlers/        # Tool handlers
│   ├── integrations/    # Supabase, Graphiti
│   ├── sdk/             # TypeScript SDK
│   ├── auth.ts          # Authentication
│   ├── mcpRouter.ts     # Request routing
│   ├── server.ts        # Entry point
│   └── types.ts         # Type definitions
├── sdk/python/          # Python SDK
├── tests/               # Test suites (176 tests, 94% coverage)
├── docs/                # Documentation
├── Dockerfile
└── docker-compose.yml
```

## More Documentation

- [Architecture](file:///Volumes/Laravel/Xaheen/xaheen-mcp/docs/ARCHITECTURE.md)
- [SDK Guide](file:///Volumes/Laravel/Xaheen/xaheen-mcp/docs/SDK_GUIDE.md)
- [cURL Examples](file:///Volumes/Laravel/Xaheen/xaheen-mcp/docs/CURL_EXAMPLES.md)
- [Deployment](file:///Volumes/Laravel/Xaheen/xaheen-mcp/docs/DEPLOYMENT.md)
- [MCP Protocol](file:///Volumes/Laravel/Xaheen/xaheen-mcp/docs/mcp-protocol.md)
- [Agent Skills](file:///Volumes/Laravel/Xaheen/xaheen-mcp/docs/agent-sdk.md)
