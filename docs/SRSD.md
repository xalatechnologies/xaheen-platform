# XAHEEN - Software Requirements Specification Document (SRSD)

**Version:** 2.7.2
**Last Updated:** December 2025
**Document Status:** Final

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification Document (SRSD) provides a comprehensive technical specification for XAHEEN, an autonomous coding framework. It defines the system architecture, component interfaces, data models, and implementation requirements for developers and architects.

### 1.2 Scope
XAHEEN is a desktop application built with Electron, React, and Python that orchestrates AI agents to autonomously implement software features from natural language specifications.

### 1.3 Definitions & Acronyms
| Term | Definition |
|------|------------|
| **SDK** | Software Development Kit (Claude Agent SDK) |
| **MCP** | Model Context Protocol |
| **PTY** | Pseudoterminal |
| **IPC** | Inter-Process Communication |
| **KB** | Knowledge Base |
| **QA** | Quality Assurance |
| **BMAD** | Business Model Analysis & Design |
| **ERD** | Entity Relationship Diagram |

---

## 2. System Architecture

### 2.1 High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           XAHEEN Desktop Application                     │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  ┌──────────────────────┐         ┌──────────────────────────────────┐  │
│  │   Electron Main      │  IPC    │      Renderer Process            │  │
│  │   Process            │ ◄─────► │      (React UI)                  │  │
│  │                      │         │                                   │  │
│  │  ┌────────────────┐  │         │  ┌───────────┐  ┌─────────────┐  │  │
│  │  │ IPC Handlers   │  │         │  │ Components│  │ Zustand     │  │  │
│  │  │ (25 modules)   │  │         │  │ (197+)    │  │ Stores (20) │  │  │
│  │  └────────────────┘  │         │  └───────────┘  └─────────────┘  │  │
│  │                      │         │                                   │  │
│  │  ┌────────────────┐  │         │  ┌───────────────────────────┐   │  │
│  │  │ AgentManager   │  │         │  │ Preload Bridge            │   │  │
│  │  │ TerminalMgr    │  │         │  │ (26 API modules)          │   │  │
│  │  │ ProfileMgr     │  │         │  └───────────────────────────┘   │  │
│  │  └────────────────┘  │         │                                   │  │
│  └──────────────────────┘         └──────────────────────────────────┘  │
│              │                                                           │
│              │ Spawns                                                    │
│              ▼                                                           │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │                      Python Backend                               │   │
│  │  ┌─────────┐  ┌─────────┐  ┌──────────┐  ┌────────────────────┐  │   │
│  │  │ Agents  │  │ Specs   │  │ QA System│  │ Memory/Graphiti    │  │   │
│  │  │ (4)     │  │ Pipeline│  │          │  │                    │  │   │
│  │  └─────────┘  └─────────┘  └──────────┘  └────────────────────┘  │   │
│  │                                                                   │   │
│  │  ┌─────────────────────────────────────────────────────────────┐ │   │
│  │  │                   Claude Agent SDK                          │ │   │
│  │  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐ │ │   │
│  │  │  │ MCP Servers │  │ Security    │  │ Tool Permissions    │ │ │   │
│  │  │  │ (7+)        │  │ Hooks       │  │                     │ │ │   │
│  │  │  └─────────────┘  └─────────────┘  └─────────────────────┘ │ │   │
│  │  └─────────────────────────────────────────────────────────────┘ │   │
│  └──────────────────────────────────────────────────────────────────┘   │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
         ┌──────────────────────────────────────────────────────┐
         │                  External Services                    │
         │  ┌─────────┐ ┌────────┐ ┌────────┐ ┌───────────────┐ │
         │  │ Claude  │ │ GitHub │ │ Linear │ │ Supabase      │ │
         │  │ API     │ │ API    │ │ API    │ │               │ │
         │  └─────────┘ └────────┘ └────────┘ └───────────────┘ │
         │  ┌─────────┐ ┌────────┐ ┌────────────────────────┐  │
         │  │ Slack   │ │Perplx  │ │ Graphiti/LadybugDB     │  │
         │  │ API     │ │ API    │ │                        │  │
         │  └─────────┘ └────────┘ └────────────────────────┘  │
         └──────────────────────────────────────────────────────┘
```

### 2.2 Component Architecture

#### 2.2.1 Frontend (Electron + React)

```
┌─────────────────────────────────────────────────────────────────┐
│                    FRONTEND ARCHITECTURE                         │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌─────────────────────┐    ┌─────────────────────────────────┐ │
│  │   Main Process      │    │   Renderer Process              │ │
│  │                     │    │                                  │ │
│  │  ┌───────────────┐  │    │  ┌───────────────────────────┐  │ │
│  │  │ index.ts      │  │    │  │ App.tsx                   │  │ │
│  │  │ (Entry Point) │  │    │  │ (Root Component)          │  │ │
│  │  └───────────────┘  │    │  └───────────────────────────┘  │ │
│  │          │          │    │              │                   │ │
│  │          ▼          │    │              ▼                   │ │
│  │  ┌───────────────┐  │    │  ┌───────────────────────────┐  │ │
│  │  │ Managers      │  │    │  │ Components                │  │ │
│  │  │ ┌───────────┐ │  │    │  │ ┌─────────────────────┐  │  │ │
│  │  │ │AgentMgr   │ │  │    │  │ │ Sidebar             │  │  │ │
│  │  │ ├───────────┤ │  │    │  │ ├─────────────────────┤  │  │ │
│  │  │ │TerminalMgr│ │  │    │  │ │ KanbanBoard         │  │  │ │
│  │  │ ├───────────┤ │  │    │  │ ├─────────────────────┤  │  │ │
│  │  │ │ProfileMgr │ │  │    │  │ │ TaskDetailPanel     │  │  │ │
│  │  │ ├───────────┤ │  │    │  │ ├─────────────────────┤  │  │ │
│  │  │ │ProjectStr │ │  │    │  │ │ TerminalGrid        │  │  │ │
│  │  │ └───────────┘ │  │    │  │ ├─────────────────────┤  │  │ │
│  │  └───────────────┘  │    │  │ │ KnowledgeBase       │  │  │ │
│  │          │          │    │  │ └─────────────────────┘  │  │ │
│  │          ▼          │    │  └───────────────────────────┘  │ │
│  │  ┌───────────────┐  │    │              │                   │ │
│  │  │ IPC Handlers  │  │◄───┼──────────────┤                   │ │
│  │  │ (25 modules)  │  │    │              ▼                   │ │
│  │  │ ┌───────────┐ │  │    │  ┌───────────────────────────┐  │ │
│  │  │ │project    │ │  │    │  │ Zustand Stores            │  │ │
│  │  │ ├───────────┤ │  │    │  │ ┌─────────────────────┐  │  │ │
│  │  │ │task       │ │  │    │  │ │ project-store       │  │  │ │
│  │  │ ├───────────┤ │  │    │  │ ├─────────────────────┤  │  │ │
│  │  │ │terminal   │ │  │    │  │ │ task-store          │  │  │ │
│  │  │ ├───────────┤ │  │    │  │ ├─────────────────────┤  │  │ │
│  │  │ │github     │ │  │    │  │ │ terminal-store      │  │  │ │
│  │  │ ├───────────┤ │  │    │  │ ├─────────────────────┤  │  │ │
│  │  │ │supabase   │ │  │    │  │ │ settings-store      │  │  │ │
│  │  │ └───────────┘ │  │    │  │ └─────────────────────┘  │  │ │
│  │  └───────────────┘  │    │  └───────────────────────────┘  │ │
│  │          │          │    │                                  │ │
│  └──────────┼──────────┘    └──────────────────────────────────┘ │
│             │                         ▲                          │
│             │                         │                          │
│             └─────────────────────────┘                          │
│                     Context Bridge (Preload)                     │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

#### 2.2.2 Backend (Python)

```
┌─────────────────────────────────────────────────────────────────┐
│                    BACKEND ARCHITECTURE                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │                     Entry Points                             ││
│  │  ┌───────────┐  ┌──────────────┐  ┌────────────────────┐    ││
│  │  │ run.py    │  │spec_runner.py│  │validate_spec.py    │    ││
│  │  └───────────┘  └──────────────┘  └────────────────────┘    ││
│  └─────────────────────────────────────────────────────────────┘│
│              │                │                                  │
│              ▼                ▼                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │                     CLI Layer                                ││
│  │  ┌──────────────────────────────────────────────────────┐   ││
│  │  │ cli/main.py                                          │   ││
│  │  │ ┌────────────┐ ┌────────────┐ ┌────────────────────┐ │   ││
│  │  │ │build_cmds  │ │qa_cmds     │ │workspace_cmds      │ │   ││
│  │  │ └────────────┘ └────────────┘ └────────────────────┘ │   ││
│  │  └──────────────────────────────────────────────────────┘   ││
│  └─────────────────────────────────────────────────────────────┘│
│              │                                                   │
│              ▼                                                   │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │                     Core Layer                               ││
│  │  ┌────────────┐  ┌────────────┐  ┌────────────────────┐     ││
│  │  │ client.py  │  │ auth.py    │  │ workspace/         │     ││
│  │  │ (SDK)      │  │ (OAuth)    │  │ (Git Worktrees)    │     ││
│  │  └────────────┘  └────────────┘  └────────────────────┘     ││
│  │  ┌────────────────────────────────────────────────────┐     ││
│  │  │ security/                                          │     ││
│  │  │ ┌──────────┐ ┌──────────┐ ┌──────────────────────┐│     ││
│  │  │ │hooks.py  │ │parser.py │ │validators/           ││     ││
│  │  │ └──────────┘ └──────────┘ └──────────────────────┘│     ││
│  │  └────────────────────────────────────────────────────┘     ││
│  └─────────────────────────────────────────────────────────────┘│
│              │                                                   │
│              ▼                                                   │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │                     Agent Layer                              ││
│  │  ┌──────────────────────────────────────────────────────┐   ││
│  │  │ agents/                                              │   ││
│  │  │ ┌────────────┐ ┌────────────┐ ┌────────────────────┐ │   ││
│  │  │ │ session.py │ │ coder.py   │ │ planner.py         │ │   ││
│  │  │ │ (Execute)  │ │ (Loop)     │ │ (Followup)         │ │   ││
│  │  │ └────────────┘ └────────────┘ └────────────────────┘ │   ││
│  │  │ ┌────────────────────────────────────────────────┐   │   ││
│  │  │ │ tools_pkg/                                     │   │   ││
│  │  │ │ ┌──────────┐ ┌──────────┐ ┌──────────────────┐ │   │   ││
│  │  │ │ │registry  │ │kb_tools  │ │subtask/progress  │ │   │   ││
│  │  │ │ └──────────┘ └──────────┘ └──────────────────┘ │   │   ││
│  │  │ └────────────────────────────────────────────────┘   │   ││
│  │  └──────────────────────────────────────────────────────┘   ││
│  └─────────────────────────────────────────────────────────────┘│
│              │                                                   │
│              ▼                                                   │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │                     QA Layer                                 ││
│  │  ┌────────────┐  ┌────────────┐  ┌────────────────────┐     ││
│  │  │ loop.py    │  │ reviewer.py│  │ fixer.py           │     ││
│  │  │ (Orchest.) │  │            │  │                    │     ││
│  │  └────────────┘  └────────────┘  └────────────────────┘     ││
│  │  ┌────────────┐  ┌────────────┐                              ││
│  │  │ report.py  │  │ criteria.py│                              ││
│  │  └────────────┘  └────────────┘                              ││
│  └─────────────────────────────────────────────────────────────┘│
│              │                                                   │
│              ▼                                                   │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │                     Memory Layer                             ││
│  │  ┌──────────────────────────────────────────────────────┐   ││
│  │  │ integrations/graphiti/                               │   ││
│  │  │ ┌────────────┐ ┌────────────┐ ┌────────────────────┐ │   ││
│  │  │ │graphiti.py │ │client.py   │ │search.py           │ │   ││
│  │  │ │ (Main)     │ │(LadybugDB) │ │(Semantic)          │ │   ││
│  │  │ └────────────┘ └────────────┘ └────────────────────┘ │   ││
│  │  │ ┌────────────────────────────────────────────────┐   │   ││
│  │  │ │ providers_pkg/                                 │   │   ││
│  │  │ │ (OpenAI, Anthropic, Azure, Ollama, Google)     │   │   ││
│  │  │ └────────────────────────────────────────────────┘   │   ││
│  │  └──────────────────────────────────────────────────────┘   ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## 3. Data Models

### 3.1 Core Domain Models

#### 3.1.1 Project Model
```typescript
interface Project {
  id: string;                    // UUID
  name: string;                  // Project name
  path: string;                  // Filesystem path
  settings: ProjectSettings;     // Configuration
  gitStatus?: GitStatus;         // Git state
  createdAt: Date;
  updatedAt: Date;
}

interface ProjectSettings {
  defaultBranch: string;         // Default git branch
  worktreePath: string;          // Worktree directory
  specsPath: string;             // Specs storage path
  autoSync: boolean;             // Supabase auto-sync
  linearTeamId?: string;         // Linear integration
  slackChannelId?: string;       // Slack integration
  claudeProfileId?: string;      // Default Claude profile
}
```

#### 3.1.2 Task Model
```typescript
interface Task {
  id: string;                    // UUID
  specId: string;                // Spec directory name
  projectId: string;             // Parent project
  title: string;
  description: string;
  status: TaskStatus;
  reviewReason?: ReviewReason;
  subtasks: Subtask[];
  qaReport?: QAReport;
  logs: string[];
  metadata?: TaskMetadata;
  executionProgress?: ExecutionProgress;
  location?: 'main' | 'worktree';
  createdAt: Date;
  updatedAt: Date;
}

type TaskStatus =
  | 'backlog'      // Not started
  | 'ready'        // Ready to execute
  | 'in_progress'  // Building
  | 'ai_review'    // QA validation
  | 'human_review' // Awaiting approval
  | 'done'         // Completed
  | 'rejected';    // Rejected

interface Subtask {
  id: string;
  name: string;
  description: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  phaseId: string;
  context?: SubtaskContext;
}
```

#### 3.1.3 Implementation Plan Model
```typescript
interface ImplementationPlan {
  spec_id: string;
  spec_name: string;
  status: PlanStatus;
  phases: Phase[];
  created_at: string;
}

interface Phase {
  name: string;
  status: PhaseStatus;
  subtasks: PlanSubtask[];
}

interface PlanSubtask {
  id: string;
  name: string;
  status: SubtaskStatus;
  description: string;
  context?: {
    files: string[];
    dependencies?: string[];
  };
  result?: string;
}
```

#### 3.1.4 Claude Profile Model
```typescript
interface ClaudeProfile {
  id: string;
  name: string;
  email: string;
  isDefault: boolean;
  encryptedToken: string;        // AES-256-GCM encrypted
  usageSnapshot?: ClaudeUsageSnapshot;
  rateLimitStatus: RateLimitStatus;
  lastUsed?: Date;
  createdAt: Date;
}

interface ClaudeUsageSnapshot {
  percentUsed: number;
  resetTime?: Date;
  tier: 'free' | 'pro' | 'max';
  remaining: number;
}
```

### 3.2 Spec Directory Structure

```
.xaheen/specs/{spec-id}/
├── spec.md                    # Feature specification
├── requirements.json          # Structured requirements
├── context.json               # Codebase context
├── implementation_plan.json   # Subtask-based plan
├── qa_report.md               # QA validation results
├── QA_FIX_REQUEST.md          # Issues to fix (when rejected)
├── FOLLOWUP_REQUEST.md        # Follow-up work request
├── build-progress.txt         # Build progress notes
├── init.sh                    # Environment setup script
└── memory/
    ├── attempt_history.json   # Recovery context
    └── graphiti/              # Knowledge graph data
```

---

## 4. Interface Specifications

### 4.1 IPC Channel Definitions

#### 4.1.1 Project Channels
| Channel | Direction | Payload | Response |
|---------|-----------|---------|----------|
| `project:add` | R→M | `{ path: string }` | `IPCResult<Project>` |
| `project:remove` | R→M | `{ id: string }` | `IPCResult` |
| `project:list` | R→M | `{}` | `IPCResult<Project[]>` |
| `project:initialize` | R→M | `{ id: string }` | `IPCResult<InitResult>` |
| `project:getContext` | R→M | `{ id: string }` | `IPCResult<Context>` |

#### 4.1.2 Task Channels
| Channel | Direction | Payload | Response |
|---------|-----------|---------|----------|
| `task:list` | R→M | `{ projectId: string }` | `IPCResult<Task[]>` |
| `task:create` | R→M | `{ projectId, title, desc }` | `IPCResult<Task>` |
| `task:start` | R→M | `{ taskId, options? }` | `void` (async) |
| `task:stop` | R→M | `{ taskId }` | `void` |
| `task:review` | R→M | `{ taskId, approved, feedback? }` | `IPCResult` |

#### 4.1.3 Agent Event Channels (M→R)
| Channel | Payload |
|---------|---------|
| `agent:progress` | `{ taskId, plan: ImplementationPlan }` |
| `agent:log` | `{ taskId, log: string }` |
| `agent:status` | `{ taskId, status: TaskStatus }` |
| `agent:execution` | `{ taskId, progress: ExecutionProgress }` |
| `agent:error` | `{ taskId, error: string }` |

### 4.2 API Interfaces

#### 4.2.1 ElectronAPI Interface
```typescript
interface ElectronAPI {
  // Project Operations
  addProject(path: string): Promise<IPCResult<Project>>;
  removeProject(id: string): Promise<IPCResult>;
  getProjects(): Promise<IPCResult<Project[]>>;
  initializeProject(id: string): Promise<IPCResult<InitResult>>;

  // Task Operations
  getTasks(projectId: string): Promise<IPCResult<Task[]>>;
  createTask(projectId: string, title: string, desc: string): Promise<IPCResult<Task>>;
  startTask(taskId: string, options?: TaskStartOptions): void;
  stopTask(taskId: string): void;
  submitReview(taskId: string, approved: boolean, feedback?: string): Promise<IPCResult>;

  // Workspace Operations
  getWorktreeStatus(taskId: string): Promise<IPCResult<WorktreeStatus>>;
  mergeWorktree(taskId: string, options?: MergeOptions): Promise<IPCResult<MergeResult>>;
  discardWorktree(taskId: string): Promise<IPCResult>;

  // Terminal Operations
  createTerminal(options: TerminalOptions): Promise<IPCResult>;
  destroyTerminal(id: string): Promise<IPCResult>;
  sendTerminalInput(id: string, data: string): void;

  // Nested APIs
  github: GitHubAPI;
  kb: KBAPI;
  supabase: SupabaseAPI;
  perplexity: PerplexityAPI;
  erd: ERDAPI;
}
```

---

## 5. Security Architecture

### 5.1 Security Layers

```
┌─────────────────────────────────────────────────────────────────┐
│                    SECURITY ARCHITECTURE                         │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  Layer 1: Context Isolation (Electron)                          │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ Renderer Process                  Main Process              ││
│  │ ┌─────────────────┐              ┌─────────────────┐        ││
│  │ │ No Node.js      │──Preload────►│ Full Node.js    │        ││
│  │ │ Access          │   Bridge     │ Access          │        ││
│  │ └─────────────────┘              └─────────────────┘        ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  Layer 2: Token Encryption                                       │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ OAuth Tokens ──► AES-256-GCM Encryption ──► Secure Storage  ││
│  │                   (Per-machine key)                         ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  Layer 3: Command Validation (Backend)                           │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ Bash Command ──► Parser ──► Validator Registry ──► Execute  ││
│  │                      │                                       ││
│  │              ┌───────┴───────┐                               ││
│  │              │ Validators    │                               ││
│  │              │ ┌───────────┐ │                               ││
│  │              │ │Filesystem │ │                               ││
│  │              │ ├───────────┤ │                               ││
│  │              │ │Database   │ │                               ││
│  │              │ ├───────────┤ │                               ││
│  │              │ │Git        │ │                               ││
│  │              │ ├───────────┤ │                               ││
│  │              │ │Process    │ │                               ││
│  │              │ └───────────┘ │                               ││
│  │              └───────────────┘                               ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  Layer 4: Workspace Isolation                                    │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ Main Project ──► Git Worktree ──► Isolated Branch           ││
│  │                     │                                        ││
│  │                     └──► .worktrees/{spec}/                  ││
│  │                          (Separate working directory)        ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  Layer 5: Dynamic Allowlist                                      │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ Project Analysis ──► Technology Detection ──► Allowlist     ││
│  │                                                              ││
│  │ Detected: Node.js + React + PostgreSQL                      ││
│  │ Allowed:  npm, node, psql, git, ...                         ││
│  │ Denied:   rm -rf /, curl | bash, ...                        ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### 5.2 Security Profile
```json
{
  "project_path": "/path/to/project",
  "technology_stack": {
    "languages": ["typescript", "python"],
    "frameworks": ["react", "fastapi"],
    "databases": ["postgresql"],
    "tools": ["docker", "git"]
  },
  "allowed_commands": [
    "npm", "node", "npx", "yarn", "pnpm",
    "python", "pip", "uv", "pytest",
    "git", "docker", "psql"
  ],
  "filesystem_restrictions": {
    "read": ["/path/to/project/**"],
    "write": ["/path/to/project/**"],
    "execute": ["/path/to/project/**"]
  },
  "created_at": "2025-01-01T00:00:00Z",
  "hash": "sha256:..."
}
```

---

## 6. Agent Execution Flow

### 6.1 Spec Creation Pipeline

```
┌─────────────────────────────────────────────────────────────────┐
│                 SPEC CREATION PIPELINE                           │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  Input: Natural Language Task Description                        │
│         │                                                        │
│         ▼                                                        │
│  ┌────────────────┐                                              │
│  │ Complexity     │──► SIMPLE (3 phases)                         │
│  │ Assessment     │──► STANDARD (6 phases)                       │
│  │ (AI + Heuristic)│──► COMPLEX (8 phases)                       │
│  └────────────────┘                                              │
│         │                                                        │
│         ▼                                                        │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ SIMPLE Pipeline                                              ││
│  │ ┌──────────┐   ┌──────────┐   ┌──────────┐                   ││
│  │ │Discovery │──►│Quick Spec│──►│Validation│                   ││
│  │ └──────────┘   └──────────┘   └──────────┘                   ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ STANDARD Pipeline                                            ││
│  │ ┌──────────┐   ┌───────────┐   ┌─────────┐                   ││
│  │ │Discovery │──►│Requirements│──►│ Context │                  ││
│  │ └──────────┘   └───────────┘   └─────────┘                   ││
│  │      │              │               │                         ││
│  │      ▼              ▼               ▼                         ││
│  │ ┌──────────┐   ┌───────────┐   ┌──────────┐                  ││
│  │ │   Spec   │──►│  Planning │──►│Validation│                  ││
│  │ └──────────┘   └───────────┘   └──────────┘                  ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ COMPLEX Pipeline (adds Research & Critique)                  ││
│  │ Discovery → Requirements → Research → Context →              ││
│  │ Spec → Planning → Critique → Validation                      ││
│  └─────────────────────────────────────────────────────────────┘│
│         │                                                        │
│         ▼                                                        │
│  Output: spec.md, implementation_plan.json, context.json         │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### 6.2 Build Execution Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                 BUILD EXECUTION FLOW                             │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  Input: Spec with Implementation Plan                            │
│         │                                                        │
│         ▼                                                        │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │ 1. Workspace Setup                                          │ │
│  │    ┌──────────────┐                                         │ │
│  │    │ Create       │ ──► Branch: xaheen/{spec-name}          │ │
│  │    │ Worktree     │ ──► Path: .worktrees/{spec-name}        │ │
│  │    └──────────────┘                                         │ │
│  └────────────────────────────────────────────────────────────┘ │
│         │                                                        │
│         ▼                                                        │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │ 2. Planner Agent Session                                    │ │
│  │    ┌──────────────┐   ┌──────────────────────────────────┐  │ │
│  │    │ Claude SDK   │──►│ Generate/Refine Implementation   │  │ │
│  │    │ (planner.md) │   │ Plan with Subtasks               │  │ │
│  │    └──────────────┘   └──────────────────────────────────┘  │ │
│  └────────────────────────────────────────────────────────────┘ │
│         │                                                        │
│         ▼                                                        │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │ 3. Coder Agent Loop                                         │ │
│  │    ┌──────────────────────────────────────────────────────┐ │ │
│  │    │                                                      │ │ │
│  │    │  ┌─────────────┐   ┌─────────────┐                   │ │ │
│  │    │  │ Get Next    │──►│ Create SDK  │                   │ │ │
│  │    │  │ Subtask     │   │ Client      │                   │ │ │
│  │    │  └─────────────┘   └─────────────┘                   │ │ │
│  │    │         │                 │                          │ │ │
│  │    │         ▼                 ▼                          │ │ │
│  │    │  ┌─────────────────────────────────┐                 │ │ │
│  │    │  │ Run Agent Session (coder.md)    │                 │ │ │
│  │    │  │ - Execute tools                 │                 │ │ │
│  │    │  │ - Write code                    │                 │ │ │
│  │    │  │ - Run tests                     │                 │ │ │
│  │    │  │ - Commit changes                │                 │ │ │
│  │    │  └─────────────────────────────────┘                 │ │ │
│  │    │         │                                            │ │ │
│  │    │         ▼                                            │ │ │
│  │    │  ┌─────────────┐   ┌─────────────┐                   │ │ │
│  │    │  │ Update      │──►│ Save to     │                   │ │ │
│  │    │  │ Progress    │   │ Memory      │                   │ │ │
│  │    │  └─────────────┘   └─────────────┘                   │ │ │
│  │    │         │                                            │ │ │
│  │    │         ▼                                            │ │ │
│  │    │  ┌─────────────┐                                     │ │ │
│  │    │  │ All Done?   │── No ──► Loop                       │ │ │
│  │    │  └─────────────┘                                     │ │ │
│  │    │         │ Yes                                        │ │ │
│  │    │         ▼                                            │ │ │
│  │    └──────────────────────────────────────────────────────┘ │ │
│  └────────────────────────────────────────────────────────────┘ │
│         │                                                        │
│         ▼                                                        │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │ 4. QA Validation Loop                                       │ │
│  │    ┌──────────────────────────────────────────────────────┐ │ │
│  │    │ QA Reviewer ──► Approved? ──► Complete               │ │ │
│  │    │      │              │                                 │ │ │
│  │    │      │              └── No ──► QA Fixer ──► Loop     │ │ │
│  │    │      │                                                │ │ │
│  │    │      └── Max Iterations? ──► Escalate to Human       │ │ │
│  │    └──────────────────────────────────────────────────────┘ │ │
│  └────────────────────────────────────────────────────────────┘ │
│         │                                                        │
│         ▼                                                        │
│  Output: Completed Feature in Worktree                           │
│          Ready for Human Review & Merge                          │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## 7. Memory System Architecture

### 7.1 Graphiti Integration

```
┌─────────────────────────────────────────────────────────────────┐
│                    MEMORY SYSTEM                                 │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ Graphiti (Primary)                                          ││
│  │ ┌─────────────────────────────────────────────────────────┐ ││
│  │ │ Knowledge Graph (LadybugDB)                             │ ││
│  │ │                                                         │ ││
│  │ │  ┌─────────┐     ┌─────────┐     ┌─────────┐           │ ││
│  │ │  │ Nodes   │────►│Relations│────►│Episodes │           │ ││
│  │ │  │(Entities│     │ (Facts) │     │(Sessions│           │ ││
│  │ │  └─────────┘     └─────────┘     └─────────┘           │ ││
│  │ │       │               │               │                 │ ││
│  │ │       └───────────────┼───────────────┘                 │ ││
│  │ │                       ▼                                 │ ││
│  │ │              ┌─────────────────┐                        │ ││
│  │ │              │ Vector Embeddings│                       │ ││
│  │ │              │ (Semantic Search)│                       │ ││
│  │ │              └─────────────────┘                        │ ││
│  │ └─────────────────────────────────────────────────────────┘ ││
│  │                                                              ││
│  │ Episode Types:                                               ││
│  │ • SESSION_INSIGHT - Session learnings                        ││
│  │ • GOTCHA - Known issues                                      ││
│  │ • PATTERN - Detected patterns                                ││
│  │ • CODEBASE_DISCOVERY - File/structure findings               ││
│  │ • TASK_OUTCOME - Task completion results                     ││
│  │ • QA_RESULT - QA validation results                          ││
│  │ • HISTORICAL_CONTEXT - Historical information                ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ File-Based Fallback                                         ││
│  │ ┌─────────────────────────────────────────────────────────┐ ││
│  │ │ .xaheen/specs/{spec}/memory/                            │ ││
│  │ │ ├── sessions.json      (Session state)                  │ ││
│  │ │ ├── patterns.json      (Detected patterns)              │ ││
│  │ │ ├── codebase_map.json  (File structure)                 │ ││
│  │ │ └── attempt_history.json (Recovery context)             │ ││
│  │ └─────────────────────────────────────────────────────────┘ ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ Multi-Provider Support                                      ││
│  │ ┌──────────────────┐  ┌──────────────────────────────────┐ ││
│  │ │ LLM Providers    │  │ Embedder Providers               │ ││
│  │ │ • OpenAI         │  │ • OpenAI (text-embedding-3)      │ ││
│  │ │ • Anthropic      │  │ • Voyage AI                      │ ││
│  │ │ • Azure OpenAI   │  │ • Azure OpenAI                   │ ││
│  │ │ • Ollama         │  │ • Ollama                         │ ││
│  │ │ • Google AI      │  │ • Google AI                      │ ││
│  │ └──────────────────┘  └──────────────────────────────────┘ ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## 8. Technology Stack

### 8.1 Frontend Stack
| Layer | Technology | Version |
|-------|------------|---------|
| Desktop Framework | Electron | 39.x |
| UI Framework | React | 19.x |
| Language | TypeScript | 5.9.x |
| Build Tool | Vite + Electron-Vite | 3.x |
| State Management | Zustand | 5.x |
| UI Components | Radix UI | Latest |
| Styling | Tailwind CSS | 4.x |
| Terminal | xterm.js | 5.x |
| i18n | react-i18next | 15.x |
| Diagrams | React Flow | 11.x |
| Drag & Drop | DnD Kit | 6.x |

### 8.2 Backend Stack
| Layer | Technology | Version |
|-------|------------|---------|
| Runtime | Python | 3.12+ |
| AI SDK | Claude Agent SDK | Latest |
| CLI | argparse | stdlib |
| Process | subprocess | stdlib |
| Memory | Graphiti + LadybugDB | Latest |
| Git | GitPython | 3.x |

### 8.3 External APIs
| Service | Purpose |
|---------|---------|
| Claude API | AI agent execution |
| GitHub API | Issue/PR integration |
| Linear API | Project management |
| Supabase | Cloud sync, storage |
| Slack API | Notifications |
| Perplexity API | Web research |

---

## 9. Deployment Architecture

### 9.1 Desktop Distribution
```
┌─────────────────────────────────────────────────────────────────┐
│                    DISTRIBUTION                                  │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ Build Pipeline (GitHub Actions)                             ││
│  │                                                              ││
│  │ ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────┐ ││
│  │ │ Checkout │─►│ Build    │─►│ Package  │─►│ Release      │ ││
│  │ │          │  │ (all OS) │  │ (signed) │  │ (auto-update)│ ││
│  │ └──────────┘  └──────────┘  └──────────┘  └──────────────┘ ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ Platform Artifacts                                          ││
│  │                                                              ││
│  │ macOS:    XAHEEN-{version}-arm64.dmg                        ││
│  │           XAHEEN-{version}-x64.dmg                          ││
│  │                                                              ││
│  │ Windows:  XAHEEN-Setup-{version}.exe (NSIS)                 ││
│  │           XAHEEN-{version}-win.zip                          ││
│  │                                                              ││
│  │ Linux:    XAHEEN-{version}.AppImage                         ││
│  │           XAHEEN-{version}.deb                              ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ Auto-Update Flow                                            ││
│  │                                                              ││
│  │ App Start ──► Check Update ──► Download ──► Install         ││
│  │               (Background)      (Background)  (On Restart)  ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## 10. Testing Requirements

### 10.1 Test Categories
| Category | Tools | Coverage Target |
|----------|-------|-----------------|
| Unit Tests | pytest, vitest | > 80% |
| Integration | pytest | > 60% |
| E2E | Playwright, Electron CDP | Critical paths |
| Security | Custom validators | 100% hooks |

### 10.2 QA Automation
- QA Reviewer agent validates acceptance criteria
- Browser automation for UI testing (Playwright/Puppeteer/Electron)
- Automated regression testing on CI

---

## Appendix A: Configuration Reference

### Environment Variables
```bash
# Required
CLAUDE_CODE_OAUTH_TOKEN=    # Claude SDK OAuth token

# Optional - Model
AUTO_BUILD_MODEL=claude-sonnet-4-5-20250929

# Optional - Memory
GRAPHITI_ENABLED=true
GRAPHITI_MCP_URL=           # Graphiti MCP server URL
ANTHROPIC_API_KEY=          # For Graphiti LLM
OPENAI_API_KEY=             # For embeddings

# Optional - Integrations
LINEAR_API_KEY=             # Linear project management
SLACK_WEBHOOK_URL=          # Slack notifications
ELECTRON_MCP_ENABLED=true   # Electron app testing
```

---

*Document maintained by the XAHEEN Engineering Team*
