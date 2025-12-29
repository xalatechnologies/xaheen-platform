# VPS Autonomous Deployment Plan

> Planning document for deploying Xaheen to a Virtual Private Server with offline capabilities, local LLM fallback, and Slack integration for human-in-the-loop notifications.

## Problem Statement

When working remotely or in transit:
1. **Internet connectivity is unreliable** - agents lose access to cloud LLMs (Claude API)
2. **No persistent runtime** - the app only runs on local machine
3. **No remote notifications** - can't monitor agent progress or respond to requests

## Solution Overview

Deploy Xaheen to a VPS that:
- Runs autonomously 24/7
- Falls back to local LLMs when cloud APIs are unavailable
- Notifies users via Slack for human-in-the-loop interactions
- Syncs work with local development environment

---

## Existing Infrastructure (Already Implemented)

### Provider Architecture
The codebase already has a robust multi-provider system:

#### 1. Graphiti Provider Factory (`apps/backend/integrations/graphiti/providers_pkg/`)
```
providers_pkg/
├── factory.py                    # create_llm_client(), create_embedder()
├── llm_providers/
│   ├── openrouter_llm.py        # OpenRouter via OpenAI-compatible API
│   ├── ollama_llm.py            # Ollama via OpenAI-compatible API
│   ├── anthropic_llm.py         # Anthropic Claude
│   ├── openai_llm.py            # OpenAI
│   ├── google_llm.py            # Google AI
│   └── azure_openai_llm.py      # Azure OpenAI
├── embedder_providers/
│   ├── openrouter_embedder.py   # OpenRouter embeddings
│   ├── ollama_embedder.py       # Ollama embeddings
│   └── ...
└── validators.py                 # Connection validation
```

#### 2. Sidecar Provider (`apps/backend/core/sidecar_provider.py`)
Already supports alternative LLMs for non-primary tasks:
- **Providers**: OpenRouter, Ollama, LM Studio
- **Tasks**: Summarization, insight extraction, embeddings
- **Config via env**: `SIDECAR_LLM_PROVIDER`, `SIDECAR_LLM_BASE_URL`, `SIDECAR_LLM_MODEL`

```python
class SidecarProvider(str, Enum):
    DISABLED = "disabled"
    OPENROUTER = "openrouter"
    OLLAMA = "ollama"
    LMSTUDIO = "lmstudio"
```

#### 3. Ollama Model Detector (`apps/backend/ollama_model_detector.py`)
- Lists available Ollama models
- Detects embedding models with known dimensions
- Provides recommended models for download

#### 4. GraphitiConfig (`apps/backend/integrations/graphiti/config.py`)
Full multi-provider configuration:
```python
class LLMProvider(str, Enum):
    OPENAI = "openai"
    ANTHROPIC = "anthropic"
    AZURE_OPENAI = "azure_openai"
    OLLAMA = "ollama"
    GOOGLE = "google"
    OPENROUTER = "openrouter"
```

#### 5. Frontend Settings (`apps/frontend/src/shared/types/settings.ts`)
Global API key management:
```typescript
interface AppSettings {
  globalOpenRouterApiKey?: string;
  graphitiLlmProvider?: 'openai' | 'anthropic' | 'google' | 'groq' | 'ollama';
  ollamaBaseUrl?: string;
  supabaseEmbeddingModel?: 'openai' | 'ollama' | 'voyage';
}
```

### What This Means for VPS Deployment
- **No new provider implementations needed** - OpenRouter and Ollama already work
- **Sidecar pattern established** - extend for more tasks
- **Configuration via environment** - easy Docker/VPS deployment
- **Primary coding still requires Claude SDK** - this is the main constraint

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         VPS (Cloud)                             │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │   Xaheen   │  │   Ollama/vLLM   │  │    PostgreSQL   │ │
│  │   (Headless)    │◄─┤  (Local LLM)    │  │    (Supabase)   │ │
│  └────────┬────────┘  └─────────────────┘  └─────────────────┘ │
│           │                                                     │
│  ┌────────▼────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │  Task Queue     │  │   Git Repos     │  │   File Storage  │ │
│  │  (Redis/BullMQ) │  │   (Worktrees)   │  │   (S3/MinIO)    │ │
│  └────────┬────────┘  └─────────────────┘  └─────────────────┘ │
│           │                                                     │
│  ┌────────▼────────────────────────────────────────────────┐   │
│  │                    Notification Service                  │   │
│  │  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────────┐ │   │
│  │  │  Slack  │  │  Email  │  │ Discord │  │  Webhooks   │ │   │
│  │  └─────────┘  └─────────┘  └─────────┘  └─────────────┘ │   │
│  └─────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
                              │
                              │ Sync (Git/API)
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Local Development Machine                    │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │  Xaheen    │  │   IDE/Editor    │  │  Slack Desktop  │ │
│  │  (Desktop App)  │  │   (VS Code)     │  │  (Notifications)│ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

---

## Phase 1: Headless Server Mode

### Goal
Run Xaheen without Electron GUI on a server.

### Tasks

#### 1.1 Extract Core from Electron
- Separate business logic from Electron-specific code
- Create `@xaheen/core` package with:
  - Agent orchestration
  - Task execution
  - LLM integration
  - File operations
  - Git operations

#### 1.2 Create Server Runtime
```typescript
// packages/server/src/index.ts
import { AgentOrchestrator, TaskQueue, LLMProvider } from '@xaheen/core';
import { SlackNotifier } from './notifiers/slack';
import { APIServer } from './api';

async function main() {
  const llmProvider = new LLMProvider({
    primary: 'anthropic',
    fallback: 'ollama',
    fallbackModel: 'llama3.1:70b'
  });

  const notifier = new SlackNotifier({
    token: process.env.SLACK_BOT_TOKEN,
    channel: process.env.SLACK_CHANNEL
  });

  const orchestrator = new AgentOrchestrator({
    llmProvider,
    notifier,
    projectPath: process.env.PROJECT_PATH
  });

  const api = new APIServer({ orchestrator, port: 3000 });
  await api.start();
}
```

#### 1.3 Monorepo Structure
```
xaheen/
├── apps/
│   ├── frontend/          # Electron desktop app (existing)
│   ├── server/            # Headless server runtime (new)
│   └── web/               # Web dashboard (future)
├── packages/
│   ├── core/              # Shared business logic (extract)
│   ├── llm/               # LLM provider abstraction (new)
│   ├── notifiers/         # Slack, Discord, Email (new)
│   └── queue/             # Task queue management (new)
```

---

## Phase 2: Local LLM Fallback (Leveraging Existing Code)

### Goal
Extend existing sidecar provider pattern for offline/fallback scenarios.

### Already Implemented ✓

#### Sidecar Provider System
```python
# apps/backend/core/sidecar_provider.py - ALREADY EXISTS
async def sidecar_complete(prompt, system, max_tokens, temperature) -> str | None:
    config = SidecarConfig.from_env()
    if config.provider == SidecarProvider.OLLAMA:
        return await _ollama_complete(...)
    elif config.provider in (SidecarProvider.OPENROUTER, SidecarProvider.LMSTUDIO):
        return await _openai_compatible_complete(...)
```

#### Ollama Integration
```python
# apps/backend/integrations/graphiti/providers_pkg/llm_providers/ollama_llm.py
def create_ollama_llm_client(config):
    base_url = config.ollama_base_url  # default: http://localhost:11434
    if not base_url.endswith("/v1"):
        base_url = base_url.rstrip("/") + "/v1"
    return OpenAIGenericClient(config=llm_config)
```

#### OpenRouter Integration
```python
# apps/backend/integrations/graphiti/providers_pkg/llm_providers/openrouter_llm.py
def create_openrouter_llm_client(config):
    llm_config = LLMConfig(
        api_key=config.openrouter_api_key,
        model=config.openrouter_llm_model,  # e.g., "anthropic/claude-3.5-sonnet"
        base_url=config.openrouter_base_url,  # https://openrouter.ai/api/v1
    )
    return OpenAIClient(config=llm_config)
```

### New Work Required

#### 2.1 Extend Sidecar to More Tasks
Currently sidecar handles: summarization, insight extraction, embeddings.

**Add support for:**
- Spec creation fallback (when Claude unavailable)
- Planning phase fallback
- Simple coding tasks (bug fixes, refactors)

```python
# apps/backend/core/sidecar_provider.py - EXTEND
class SidecarTaskType(str, Enum):
    SUMMARIZATION = "summarization"
    INSIGHT = "insight"
    EMBEDDING = "embedding"
    # NEW
    SPEC_CREATION = "spec_creation"
    PLANNING = "planning"
    SIMPLE_CODING = "simple_coding"

def can_handle_offline(task_type: SidecarTaskType, complexity: int) -> bool:
    """Determine if sidecar can handle task offline."""
    offline_capable = {
        SidecarTaskType.SUMMARIZATION: 10,
        SidecarTaskType.INSIGHT: 8,
        SidecarTaskType.SPEC_CREATION: 6,
        SidecarTaskType.PLANNING: 5,
        SidecarTaskType.SIMPLE_CODING: 4,
    }
    return complexity <= offline_capable.get(task_type, 0)
```

#### 2.2 Health Monitor Service
```python
# apps/backend/core/provider_health.py - NEW
import asyncio
import httpx

class ProviderHealthMonitor:
    def __init__(self):
        self.status = {
            "claude_api": False,
            "openrouter": False,
            "ollama": False,
        }
    
    async def check_claude(self) -> bool:
        # Check if Claude API is reachable
        try:
            # Simple health check via Anthropic API
            return True
        except:
            return False
    
    async def check_ollama(self, base_url: str = "http://localhost:11434") -> bool:
        try:
            async with httpx.AsyncClient(timeout=5) as client:
                resp = await client.get(f"{base_url}/api/tags")
                return resp.status_code == 200
        except:
            return False
    
    async def check_openrouter(self, api_key: str) -> bool:
        try:
            async with httpx.AsyncClient(timeout=5) as client:
                resp = await client.get(
                    "https://openrouter.ai/api/v1/models",
                    headers={"Authorization": f"Bearer {api_key}"}
                )
                return resp.status_code == 200
        except:
            return False
```

#### 2.3 Recommended Local Models

| Use Case | Ollama Model | VRAM | Notes |
|----------|-------------|------|-------|
| Coding (primary) | `deepseek-coder-v2:16b` | 12GB | Best code quality |
| Coding (light) | `codellama:7b` | 6GB | Fast, decent quality |
| General/Planning | `llama3.2:3b` | 3GB | Already default in sidecar |
| Embeddings | `nomic-embed-text` | 1GB | Already recommended |

#### 2.4 Environment Configuration
```bash
# .env for VPS deployment
# Primary (Claude SDK - requires internet)
ANTHROPIC_API_KEY=sk-ant-...

# Fallback 1: OpenRouter (many models, requires internet)
OPENROUTER_API_KEY=sk-or-...
SIDECAR_LLM_PROVIDER=openrouter
SIDECAR_LLM_MODEL=anthropic/claude-3-haiku

# Fallback 2: Ollama (local, no internet needed)
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_LLM_MODEL=deepseek-coder-v2:16b
OLLAMA_EMBEDDING_MODEL=nomic-embed-text

# Fallback strategy
PROVIDER_FALLBACK_ORDER=claude,openrouter,ollama
OFFLINE_MODE_ENABLED=true
```

---

## Phase 3: Slack Integration

### Goal
Enable bidirectional communication with agents via Slack.

### Features

#### 3.1 Outbound Notifications
- Task started/completed/failed
- Human review required
- Agent stuck/needs help
- Daily progress summary

#### 3.2 Inbound Commands
- `/xaheen start <task>` - Start a task
- `/xaheen status` - Get current status
- `/xaheen approve <task-id>` - Approve pending review
- `/xaheen reject <task-id> <feedback>` - Reject with feedback
- `/xaheen pause` - Pause all agents
- `/xaheen resume` - Resume agents

### Implementation

#### 3.3 Slack Bot Setup
```typescript
// packages/notifiers/src/slack.ts
import { App } from '@slack/bolt';

export class SlackNotifier {
  private app: App;
  
  constructor(config: SlackConfig) {
    this.app = new App({
      token: config.token,
      signingSecret: config.signingSecret,
      appToken: config.appToken,
      socketMode: true
    });
    
    this.registerCommands();
    this.registerActions();
  }
  
  async notify(event: AgentEvent): Promise<void> {
    const blocks = this.formatEventBlocks(event);
    await this.app.client.chat.postMessage({
      channel: this.channel,
      blocks
    });
  }
  
  private formatEventBlocks(event: AgentEvent): Block[] {
    switch (event.type) {
      case 'review_required':
        return this.reviewRequiredBlocks(event);
      case 'task_completed':
        return this.taskCompletedBlocks(event);
      case 'agent_stuck':
        return this.agentStuckBlocks(event);
      default:
        return this.genericBlocks(event);
    }
  }
}
```

#### 3.4 Interactive Messages
```typescript
// Review request with approve/reject buttons
private reviewRequiredBlocks(event: ReviewEvent): Block[] {
  return [
    {
      type: 'header',
      text: { type: 'plain_text', text: '🔍 Review Required' }
    },
    {
      type: 'section',
      text: { type: 'mrkdwn', text: `*Task:* ${event.taskTitle}\n*Changes:* ${event.changesCount} files` }
    },
    {
      type: 'actions',
      elements: [
        {
          type: 'button',
          text: { type: 'plain_text', text: '✅ Approve' },
          style: 'primary',
          action_id: `approve_${event.taskId}`
        },
        {
          type: 'button',
          text: { type: 'plain_text', text: '❌ Reject' },
          style: 'danger',
          action_id: `reject_${event.taskId}`
        },
        {
          type: 'button',
          text: { type: 'plain_text', text: '👁️ View Diff' },
          url: event.diffUrl
        }
      ]
    }
  ];
}
```

---

## Phase 4: VPS Deployment

### Recommended VPS Specs

| Tier | Use Case | Specs | Monthly Cost |
|------|----------|-------|--------------|
| Basic | Cloud LLM only | 4 vCPU, 8GB RAM, 100GB SSD | ~$40/mo |
| Standard | Light local LLM | 8 vCPU, 32GB RAM, 200GB SSD | ~$150/mo |
| Premium | Full local LLM | 16 vCPU, 64GB RAM, 500GB SSD, GPU | ~$500/mo |

### Recommended Providers
1. **Hetzner** - Best value in EU
2. **DigitalOcean** - Simple, good API
3. **Vultr** - GPU options available
4. **RunPod** - GPU-first, great for local LLM
5. **AWS/GCP/Azure** - Enterprise, most features

### 4.1 Docker Deployment
```yaml
# docker-compose.yml
version: '3.8'

services:
  xaheen:
    build: ./apps/server
    environment:
      - ANTHROPIC_API_KEY=${ANTHROPIC_API_KEY}
      - SLACK_BOT_TOKEN=${SLACK_BOT_TOKEN}
      - DATABASE_URL=${DATABASE_URL}
      - OLLAMA_HOST=http://ollama:11434
    volumes:
      - ./projects:/app/projects
      - ~/.ssh:/root/.ssh:ro
    depends_on:
      - ollama
      - redis
      - postgres
    restart: unless-stopped

  ollama:
    image: ollama/ollama:latest
    volumes:
      - ollama_data:/root/.ollama
    deploy:
      resources:
        reservations:
          devices:
            - driver: nvidia
              count: all
              capabilities: [gpu]
    restart: unless-stopped

  redis:
    image: redis:7-alpine
    volumes:
      - redis_data:/data
    restart: unless-stopped

  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: auto_claude
      POSTGRES_USER: ${DB_USER}
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    restart: unless-stopped

volumes:
  ollama_data:
  redis_data:
  postgres_data:
```

### 4.2 Terraform Infrastructure
```hcl
# infrastructure/main.tf
resource "hetzner_server" "auto_claude" {
  name        = "xaheen-prod"
  server_type = "cpx51"  # 16 vCPU, 32GB RAM
  image       = "ubuntu-22.04"
  location    = "fsn1"
  
  ssh_keys = [hetzner_ssh_key.main.id]
  
  user_data = file("${path.module}/cloud-init.yaml")
}

resource "hetzner_volume" "projects" {
  name     = "xaheen-projects"
  size     = 200
  server_id = hetzner_server.auto_claude.id
}
```

---

## Phase 5: Sync & Collaboration

### Goal
Keep VPS and local machines in sync.

### 5.1 Git-Based Sync
- All work happens in Git branches
- VPS pushes to remote on task completion
- Local pulls to review changes

### 5.2 Real-Time Sync (Optional)
```typescript
// Using Syncthing or rsync
interface SyncConfig {
  localPath: string;
  remotePath: string;
  excludePatterns: string[];
  syncInterval: number;
}
```

### 5.3 State Synchronization
```typescript
// Sync task state between VPS and local
interface TaskSyncService {
  pushTaskState(taskId: string): Promise<void>;
  pullTaskState(taskId: string): Promise<Task>;
  resolveConflicts(local: Task, remote: Task): Task;
}
```

---

## Implementation Roadmap (Revised)

> **Note**: Reduced scope due to existing OpenRouter/Ollama implementations.

### Sprint 1: Headless Server Mode (1.5 weeks)
- [ ] Create `apps/server/` package (headless runtime)
- [ ] Extract Electron-specific code from core logic
- [ ] Create REST/WebSocket API for remote control
- [ ] Add task queue (Redis + BullMQ)
- [ ] Basic health endpoints

### Sprint 2: Provider Fallback Extension (1 week)
- [ ] Add `ProviderHealthMonitor` service
- [ ] Extend `SidecarTaskType` enum for more task types
- [ ] Implement `PROVIDER_FALLBACK_ORDER` logic
- [ ] Add complexity-based routing
- [ ] Test offline scenarios with Ollama

### Sprint 3: Slack Integration (1 week)
- [ ] Set up Slack app in workspace
- [ ] Implement `SlackNotifier` class
- [ ] Add outbound notifications (task status, review requests)
- [ ] Implement slash commands (`/xaheen start|status|approve`)
- [ ] Add interactive message buttons for approvals

### Sprint 4: VPS Deployment (0.5 week)
- [ ] Create `docker-compose.yml` with Ollama, Redis, PostgreSQL
- [ ] Create deployment scripts
- [ ] Configure environment variables
- [ ] Deploy to VPS (Hetzner/DigitalOcean)
- [ ] Set up basic monitoring

### Sprint 5: Testing & Documentation (0.5 week)
- [ ] End-to-end testing (VPS + Slack + offline mode)
- [ ] Document deployment process
- [ ] Document Slack commands
- [ ] Create runbook for operations

**Total: ~4.5 weeks** (reduced from 6 weeks due to existing infrastructure)

---

## Security Considerations

1. **API Keys** - Use environment variables, never commit
2. **SSH Keys** - Mount read-only, use deploy keys
3. **Network** - VPN or Tailscale for secure access
4. **Secrets Management** - HashiCorp Vault or similar
5. **Audit Logging** - Log all agent actions
6. **Access Control** - RBAC for multi-user scenarios

---

## Cost Estimation

| Component | Monthly Cost |
|-----------|-------------|
| VPS (Standard tier) | $150 |
| Anthropic API (Claude) | ~$100-500 (usage based) |
| Supabase (if cloud) | $25 |
| Domain + SSL | $1 |
| Monitoring (Grafana Cloud) | $0 (free tier) |
| **Total** | **~$275-675/mo** |

---

## Open Questions

1. **Multi-project support?** - Run agents for multiple projects simultaneously?
2. **Team access?** - Multiple users controlling agents?
3. **Priority queue?** - Some tasks more urgent than others?
4. **Cost limits?** - Cap on API spend per day/month?
5. **Backup strategy?** - How to backup project state?

---

## Next Steps

1. Review and approve this plan
2. Create detailed technical spec for Phase 1
3. Set up Slack app in workspace
4. Choose VPS provider
5. Begin Sprint 1 implementation
