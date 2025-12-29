# XAHEEN - Complete Project Overview

**Version:** 2.7.2 **Last Updated:** December 29, 2025

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Feature Catalog](#2-feature-catalog)
3. [Module Reference](#3-module-reference)
4. [Technical Architecture](#4-technical-architecture)
5. [Codebase Structure](#5-codebase-structure)
6. [Integration Guide](#6-integration-guide)
7. [Roadmap](#7-roadmap)
8. [Recommendations](#8-recommendations)

---

## 1. Executive Summary

### 1.1 What is XAHEEN?

XAHEEN is a **multi-agent autonomous coding framework** that transforms natural
language task descriptions into production-ready code. It orchestrates
specialized AI agents through a sophisticated pipeline that handles everything
from requirements gathering to QA validation.

### 1.2 Key Differentiators

| Feature                  | Description                                                    |
| ------------------------ | -------------------------------------------------------------- |
| **Autonomous Execution** | Agents work independently with minimal supervision             |
| **Intelligent Planning** | AI-based complexity assessment selects optimal execution paths |
| **Quality Assurance**    | Built-in QA loop with automated and manual testing             |
| **Safe Isolation**       | Git worktrees ensure main codebase is never compromised        |
| **Memory System**        | Knowledge graph retains context across sessions                |
| **Multi-Profile**        | Multiple Claude accounts with automatic failover               |

### 1.3 Technology Summary

```
┌────────────────────────────────────────────────────────────────┐
│                      XAHEEN STACK                               │
├────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Frontend          Backend           AI/ML           Storage    │
│  ─────────         ───────           ─────           ───────    │
│  Electron 39       Python 3.12+      Claude SDK      LadybugDB  │
│  React 19          Claude SDK        Graphiti        Supabase   │
│  TypeScript 5.9    MCP Servers       Embeddings      Git        │
│  Zustand           Security Hooks    Context7        localStorage│
│  Tailwind 4        Worktrees                                    │
│                                                                 │
└────────────────────────────────────────────────────────────────┘
```

---

## 2. Feature Catalog

### 2.1 Core Features

#### Task & Spec Management

| Feature                 | Description                           | Status      |
| ----------------------- | ------------------------------------- | ----------- |
| Natural Language Input  | Describe tasks in plain English       | ✅ Complete |
| Complexity Assessment   | AI determines simple/standard/complex | ✅ Complete |
| Spec Creation Pipeline  | 3-8 phase dynamic pipeline            | ✅ Complete |
| Implementation Planning | Subtask-based execution plans         | ✅ Complete |
| Task Kanban Board       | Visual task management                | ✅ Complete |
| Task Archival           | Archive completed tasks by version    | ✅ Complete |

#### Autonomous Build System

| Feature           | Description                       | Status      |
| ----------------- | --------------------------------- | ----------- |
| Planner Agent     | Creates implementation strategies | ✅ Complete |
| Coder Agent       | Implements subtasks autonomously  | ✅ Complete |
| QA Reviewer       | Validates acceptance criteria     | ✅ Complete |
| QA Fixer          | Addresses identified issues       | ✅ Complete |
| Progress Tracking | Real-time build progress          | ✅ Complete |
| Recovery System   | Handles failures gracefully       | ✅ Complete |

#### Workspace Management

| Feature          | Description                       | Status      |
| ---------------- | --------------------------------- | ----------- |
| Git Worktrees    | Isolated development environments | ✅ Complete |
| Diff Viewing     | Syntax-highlighted code diffs     | ✅ Complete |
| Merge Preview    | Conflict detection before merge   | ✅ Complete |
| Stage-Only Merge | Partial merge option              | ✅ Complete |
| Worktree Cleanup | Automatic cleanup on completion   | ✅ Complete |

### 2.2 Intelligence Features

#### Knowledge Base System

| Feature               | Description                    | Status      |
| --------------------- | ------------------------------ | ----------- |
| Document Upload       | Upload reference documents     | ✅ Complete |
| Category Organization | PRD, requirements, data, UI-UX | ✅ Complete |
| Semantic Search       | Vector-based document search   | ✅ Complete |
| AI Summarization      | Automatic document summaries   | ✅ Complete |
| Auto-Population       | Populate from project files    | ✅ Complete |
| Version Control       | Track document changes         | ✅ Complete |

#### Memory System (Graphiti)

| Feature           | Description               | Status      |
| ----------------- | ------------------------- | ----------- |
| Knowledge Graph   | Semantic relationships    | ✅ Complete |
| Session Insights  | Persist learnings         | ✅ Complete |
| Pattern Detection | Cross-session patterns    | ✅ Complete |
| Gotcha Tracking   | Known issues catalog      | ✅ Complete |
| Multi-Provider    | OpenAI, Anthropic, Ollama | ✅ Complete |

#### Ideation & Roadmap

| Feature                 | Description                 | Status      |
| ----------------------- | --------------------------- | ----------- |
| Ideation Generation     | AI-powered brainstorming    | ✅ Complete |
| Improvement Suggestions | Performance, security, UX   | ✅ Complete |
| Roadmap Visualization   | Kanban and timeline views   | ✅ Complete |
| Competitor Analysis     | Market research integration | ✅ Complete |
| Feature Prioritization  | Priority scoring            | ✅ Complete |

### 2.3 Integration Features

#### GitHub Integration

| Feature        | Description                  | Status      |
| -------------- | ---------------------------- | ----------- |
| Issue Import   | Import issues as specs       | ✅ Complete |
| Issue Creation | Create issues from specs     | ✅ Complete |
| Status Sync    | Bidirectional status updates | ✅ Complete |
| PR Creation    | Auto-create pull requests    | ✅ Complete |
| PR Review      | Review and comment on PRs    | ✅ Complete |

#### Linear Integration

| Feature        | Description           | Status      |
| -------------- | --------------------- | ----------- |
| Issue Import   | Import Linear issues  | ✅ Complete |
| Status Updates | Real-time status sync | ✅ Complete |
| Team Selection | Multi-team support    | ✅ Complete |

#### Supabase Integration

| Feature       | Description                | Status      |
| ------------- | -------------------------- | ----------- |
| State Sync    | Cloud backup of projects   | ✅ Complete |
| Vector Search | Semantic KB queries        | ✅ Complete |
| Asset Storage | File attachments           | ✅ Complete |
| Auto-Sync     | Background synchronization | ✅ Complete |

#### Slack Integration

| Feature             | Description         | Status      |
| ------------------- | ------------------- | ----------- |
| Task Notifications  | Completion alerts   | ✅ Complete |
| Review Requests     | Human review alerts | ✅ Complete |
| Error Notifications | Failure alerts      | ✅ Complete |

### 2.4 Developer Tools

#### Terminal Management

| Feature             | Description              | Status      |
| ------------------- | ------------------------ | ----------- |
| Multi-Terminal      | Concurrent sessions      | ✅ Complete |
| PTY Support         | Full pseudoterminal      | ✅ Complete |
| Session Persistence | Survive app restarts     | ✅ Complete |
| WebGL Rendering     | High-performance display | ✅ Complete |

#### Claude Profile Management

| Feature              | Description                | Status      |
| -------------------- | -------------------------- | ----------- |
| Multi-Account        | Multiple Claude profiles   | ✅ Complete |
| Token Encryption     | AES-256-GCM security       | ✅ Complete |
| Usage Monitoring     | Real-time usage tracking   | ✅ Complete |
| Rate Limit Detection | Proactive detection        | ✅ Complete |
| Auto-Switch          | Automatic profile rotation | ✅ Complete |

#### Additional Tools

| Feature              | Description                   | Status      |
| -------------------- | ----------------------------- | ----------- |
| ERD Generator        | Database schema visualization | ✅ Complete |
| Research Assistant   | Perplexity web research       | ✅ Complete |
| Changelog Generator  | Automated changelogs          | ✅ Complete |
| Test Scanner         | Test discovery & execution    | ✅ Complete |
| BMAD Analysis        | Business model analysis       | ✅ Complete |
| **Project Overview** | Unified dashboard with tabs   | ✅ Complete |
| **Data Management**  | Database schema management    | ✅ Complete |

---

## 3. Module Reference

### 3.1 Frontend Modules

#### Main Process Modules (25 IPC Handler Sets)

| Module         | Purpose                      | Key Files                      |
| -------------- | ---------------------------- | ------------------------------ |
| **Project**    | Project CRUD, initialization | `project-handlers.ts`          |
| **Task**       | Task execution, status       | `task-handlers.ts`             |
| **Agent**      | Agent event forwarding       | `agent-events-handlers.ts`     |
| **Terminal**   | PTY management               | `terminal-handlers.ts`         |
| **GitHub**     | GitHub API integration       | `github-handlers.ts`           |
| **Linear**     | Linear API integration       | `linear-handlers.ts`           |
| **Supabase**   | Cloud sync, storage          | `supabase-handlers.ts`         |
| **KB**         | Knowledge base ops           | `kb-handlers.ts`               |
| **Ideation**   | Ideation generation          | `ideation-handlers.ts`         |
| **Insights**   | AI insights chat             | `insights-handlers.ts`         |
| **Roadmap**    | Roadmap generation           | `roadmap-handlers.ts`          |
| **Changelog**  | Changelog generation         | `changelog-handlers.ts`        |
| **Settings**   | App configuration            | `settings-handlers.ts`         |
| **Context**    | Project context              | `context-handlers.ts`          |
| **Memory**     | Graphiti queries             | `memory-handlers.ts`           |
| **ERD**        | Diagram generation           | `erd-handlers.ts`              |
| **Perplexity** | Research API                 | `perplexity-handlers.ts`       |
| **Env**        | Environment config           | `env-handlers.ts`              |
| **File**       | File operations              | `file-handlers.ts`             |
| **Slack**      | Slack integration            | `slack-handlers.ts`            |
| **BMAD**       | Business analysis            | `bmad-handlers.ts`             |
| **App Update** | Auto-updater                 | `app-update-handlers.ts`       |
| **AutoBuild**  | Source updates               | `autobuild-source-handlers.ts` |
| **Semantic**   | Semantic search              | `semantic-search-handlers.ts`  |
| **Test**       | Test discovery               | `test-scanner-handlers.ts`     |

#### Manager Services

| Manager             | Purpose             | Key Features                          |
| ------------------- | ------------------- | ------------------------------------- |
| **AgentManager**    | Agent orchestration | Session lifecycle, auto-swap, context |
| **TerminalManager** | Terminal sessions   | PTY, persistence, output parsing      |
| **ProfileManager**  | Claude profiles     | Encryption, scoring, auto-switch      |
| **ProjectStore**    | Project persistence | Disk storage, state management        |

#### Renderer Stores (20 Zustand Stores)

| Store                        | Purpose                      |
| ---------------------------- | ---------------------------- |
| `project-store`              | Projects, tabs, active state |
| `task-store`                 | Tasks, execution progress    |
| `terminal-store`             | Terminal sessions            |
| `settings-store`             | App settings                 |
| `claude-profile-store`       | Profile selection            |
| `changelog-store`            | Changelog state              |
| `context-store`              | Project context              |
| `erd-store`                  | ERD diagrams                 |
| `file-explorer-store`        | File tree                    |
| `ideation-store`             | Brainstorm ideas             |
| `insights-store`             | AI chat history              |
| `rate-limit-store`           | Rate limit alerts            |
| `release-store`              | Release info                 |
| `roadmap-store`              | Product roadmap              |
| `project-resources-store`    | Resources                    |
| `github/issues-store`        | GitHub issues                |
| `github/investigation-store` | Issue investigation          |
| `github/pr-review-store`     | PR review                    |
| `github/sync-status-store`   | Sync status                  |

### 3.2 Backend Modules

#### Agent System

| Module      | Purpose                | Key Files                  |
| ----------- | ---------------------- | -------------------------- |
| **Session** | Execute agent sessions | `agents/session.py`        |
| **Coder**   | Autonomous coding loop | `agents/coder.py`          |
| **Planner** | Follow-up planning     | `agents/planner.py`        |
| **Memory**  | Dual-layer memory      | `agents/memory_manager.py` |
| **Tools**   | Custom MCP tools       | `agents/tools_pkg/`        |

#### Spec Creation System

| Module         | Purpose             | Key Files                     |
| -------------- | ------------------- | ----------------------------- |
| **Pipeline**   | Phase orchestration | `spec/pipeline.py`            |
| **Phases**     | Individual phases   | `spec/phases/`                |
| **Complexity** | Assessment logic    | `spec/complexity.py`          |
| **Validation** | Spec validation     | `spec/validation_strategy.py` |

#### QA System

| Module       | Purpose               | Key Files        |
| ------------ | --------------------- | ---------------- |
| **Loop**     | QA orchestration      | `qa/loop.py`     |
| **Reviewer** | Acceptance validation | `qa/reviewer.py` |
| **Fixer**    | Issue resolution      | `qa/fixer.py`    |
| **Report**   | QA reporting          | `qa/report.py`   |

#### Core Infrastructure

| Module        | Purpose            | Key Files         |
| ------------- | ------------------ | ----------------- |
| **Client**    | SDK client factory | `core/client.py`  |
| **Auth**      | OAuth management   | `core/auth.py`    |
| **Security**  | Command validation | `security/`       |
| **Workspace** | Git worktrees      | `core/workspace/` |

#### Memory & Analysis

| Module       | Purpose          | Key Files                |
| ------------ | ---------------- | ------------------------ |
| **Graphiti** | Knowledge graph  | `integrations/graphiti/` |
| **Analysis** | Project analysis | `analysis/`              |
| **Context**  | Context building | `context/`               |

---

## 4. Technical Architecture

### 4.1 System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           USER INTERFACE                                 │
│  ┌─────────────────────────────────────────────────────────────────────┐│
│  │                    Electron Desktop App                              ││
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌────────────┐ ││
│  │  │  Kanban     │  │  Terminal   │  │  Knowledge  │  │  Settings  │ ││
│  │  │  Board      │  │  Grid       │  │  Base       │  │            │ ││
│  │  └─────────────┘  └─────────────┘  └─────────────┘  └────────────┘ ││
│  └─────────────────────────────────────────────────────────────────────┘│
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │ IPC
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         ELECTRON MAIN PROCESS                            │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌────────────────┐ │
│  │   Agent     │  │  Terminal   │  │   Profile   │  │    Event       │ │
│  │   Manager   │  │  Manager    │  │   Manager   │  │    Bus         │ │
│  └──────┬──────┘  └─────────────┘  └─────────────┘  └────────────────┘ │
└─────────┼───────────────────────────────────────────────────────────────┘
          │ Spawn Process
          ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         PYTHON BACKEND                                   │
│  ┌─────────────────────────────────────────────────────────────────────┐│
│  │                     Claude Agent SDK                                 ││
│  │  ┌───────────┐  ┌───────────┐  ┌───────────┐  ┌────────────────┐   ││
│  │  │  Planner  │  │  Coder    │  │  QA Rev   │  │   QA Fixer     │   ││
│  │  │  Agent    │  │  Agent    │  │  Agent    │  │   Agent        │   ││
│  │  └───────────┘  └───────────┘  └───────────┘  └────────────────┘   ││
│  └─────────────────────────────────────────────────────────────────────┘│
│  ┌─────────────────────────────────────────────────────────────────────┐│
│  │                     MCP Servers                                      ││
│  │  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌───────┐││
│  │  │ Context7 │  │ Graphiti │  │ Linear   │  │Playwright│  │ XAHEEN│││
│  │  │ (Docs)   │  │ (Memory) │  │ (PM)     │  │(Browser) │  │(Tools)│││
│  │  └──────────┘  └──────────┘  └──────────┘  └──────────┘  └───────┘││
│  └─────────────────────────────────────────────────────────────────────┘│
│  ┌─────────────────────────────────────────────────────────────────────┐│
│  │                     Security Layer                                   ││
│  │  ┌───────────────┐  ┌───────────────┐  ┌───────────────────────┐   ││
│  │  │ Command Hooks │  │ Validators    │  │ Dynamic Allowlist     │   ││
│  │  └───────────────┘  └───────────────┘  └───────────────────────┘   ││
│  └─────────────────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         STORAGE LAYER                                    │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌────────────────┐ │
│  │  LadybugDB  │  │  Supabase   │  │    Git      │  │  localStorage  │ │
│  │  (Graphiti) │  │  (Cloud)    │  │  (Worktrees)│  │  (Settings)    │ │
│  └─────────────┘  └─────────────┘  └─────────────┘  └────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         EXTERNAL SERVICES                                │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌────────────────┐ │
│  │  Claude API │  │  GitHub     │  │  Linear     │  │  Slack         │ │
│  │  (Anthropic)│  │  API        │  │  API        │  │  Webhooks      │ │
│  └─────────────┘  └─────────────┘  └─────────────┘  └────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
```

### 4.2 Data Flow Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         DATA FLOW                                        │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  1. TASK CREATION                                                        │
│  ┌────────────┐    ┌────────────┐    ┌────────────┐    ┌────────────┐  │
│  │ User Input │───►│ Complexity │───►│   Spec     │───►│Implementation│ │
│  │ (NL Task)  │    │ Assessment │    │ Creation   │    │    Plan      │ │
│  └────────────┘    └────────────┘    └────────────┘    └────────────┘  │
│                                                                          │
│  2. BUILD EXECUTION                                                      │
│  ┌────────────┐    ┌────────────┐    ┌────────────┐    ┌────────────┐  │
│  │ Worktree   │───►│  Planner   │───►│   Coder    │───►│   Memory    │ │
│  │  Setup     │    │  Session   │    │   Loop     │    │   Save      │ │
│  └────────────┘    └────────────┘    └────────────┘    └────────────┘  │
│                                                                          │
│  3. QA VALIDATION                                                        │
│  ┌────────────┐    ┌────────────┐    ┌────────────┐    ┌────────────┐  │
│  │ QA Review  │───►│ Approved?  │───►│  QA Fix    │───►│  Re-Review  │ │
│  │            │    │            │    │            │    │             │ │
│  └────────────┘    └────────────┘    └────────────┘    └────────────┘  │
│        │                 │                                               │
│        │                 ▼ Yes                                           │
│        │           ┌────────────┐                                        │
│        └──────────►│  Complete  │                                        │
│                    └────────────┘                                        │
│                                                                          │
│  4. WORKSPACE MANAGEMENT                                                 │
│  ┌────────────┐    ┌────────────┐    ┌────────────┐    ┌────────────┐  │
│  │  Human     │───►│   Merge    │───►│  Branch    │───►│  Cleanup    │ │
│  │  Review    │    │  Preview   │    │  Merge     │    │  Worktree   │ │
│  └────────────┘    └────────────┘    └────────────┘    └────────────┘  │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

### 4.3 Agent Communication Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    AGENT COMMUNICATION                                   │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│                        ┌─────────────────┐                               │
│                        │  AgentManager   │                               │
│                        │  (Orchestrator) │                               │
│                        └────────┬────────┘                               │
│                                 │                                        │
│            ┌────────────────────┼────────────────────┐                   │
│            ▼                    ▼                    ▼                   │
│   ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐         │
│   │ Spec Creation   │  │ Build Execution │  │ QA Validation   │         │
│   │                 │  │                 │  │                 │         │
│   │ ┌─────────────┐ │  │ ┌─────────────┐ │  │ ┌─────────────┐ │         │
│   │ │  Gatherer   │ │  │ │  Planner    │ │  │ │  Reviewer   │ │         │
│   │ └─────────────┘ │  │ └─────────────┘ │  │ └─────────────┘ │         │
│   │       │         │  │       │         │  │       │         │         │
│   │       ▼         │  │       ▼         │  │       ▼         │         │
│   │ ┌─────────────┐ │  │ ┌─────────────┐ │  │ ┌─────────────┐ │         │
│   │ │ Researcher  │ │  │ │   Coder     │ │  │ │   Fixer     │ │         │
│   │ └─────────────┘ │  │ │   (Loop)    │ │  │ │   (Loop)    │ │         │
│   │       │         │  │ └─────────────┘ │  │ └─────────────┘ │         │
│   │       ▼         │  │                 │  │                 │         │
│   │ ┌─────────────┐ │  │                 │  │                 │         │
│   │ │   Writer    │ │  │                 │  │                 │         │
│   │ └─────────────┘ │  │                 │  │                 │         │
│   │       │         │  │                 │  │                 │         │
│   │       ▼         │  │                 │  │                 │         │
│   │ ┌─────────────┐ │  │                 │  │                 │         │
│   │ │   Critic    │ │  │                 │  │                 │         │
│   │ └─────────────┘ │  │                 │  │                 │         │
│   └─────────────────┘  └─────────────────┘  └─────────────────┘         │
│                                                                          │
│   Shared Resources:                                                      │
│   ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐   │
│   │ Memory      │  │ Tools       │  │ Security    │  │ Recovery    │   │
│   │ (Graphiti)  │  │ (MCP)       │  │ (Hooks)     │  │ (Manager)   │   │
│   └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘   │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 5. Codebase Structure

### 5.1 Repository Tree

```
autonomous-coding/
├── apps/
│   ├── backend/                          # Python Backend (4,350+ files)
│   │   ├── agents/                       # Agent implementations
│   │   │   ├── __init__.py
│   │   │   ├── base.py                   # Shared constants
│   │   │   ├── coder.py                  # Autonomous coding loop
│   │   │   ├── planner.py                # Follow-up planning
│   │   │   ├── session.py                # Agent session execution
│   │   │   ├── memory_manager.py         # Dual-layer memory
│   │   │   ├── utils.py                  # Git ops, plan management
│   │   │   └── tools_pkg/                # Custom MCP tools
│   │   │       ├── registry.py           # Tool creation
│   │   │       ├── models.py             # Tool constants
│   │   │       ├── permissions.py        # Permission management
│   │   │       ├── kb_tools.py           # KB query tools
│   │   │       └── tools/                # Tool implementations
│   │   │           ├── memory.py
│   │   │           ├── progress.py
│   │   │           ├── qa.py
│   │   │           └── subtask.py
│   │   │
│   │   ├── analysis/                     # Project analysis
│   │   │   ├── project_analyzer.py       # Facade
│   │   │   └── analyzers/                # Detection modules
│   │   │       ├── framework_analyzer.py
│   │   │       ├── database_detector.py
│   │   │       └── context/              # Context analyzers
│   │   │
│   │   ├── cli/                          # Command-line interface
│   │   │   ├── main.py                   # Entry point
│   │   │   ├── build_commands.py
│   │   │   ├── qa_commands.py
│   │   │   ├── workspace_commands.py
│   │   │   ├── followup_commands.py
│   │   │   └── utils.py
│   │   │
│   │   ├── context/                      # Context building
│   │   │   ├── builder.py
│   │   │   ├── main.py
│   │   │   ├── search.py
│   │   │   └── graphiti_integration.py
│   │   │
│   │   ├── core/                         # Core infrastructure
│   │   │   ├── client.py                 # SDK client factory
│   │   │   ├── auth.py                   # OAuth management
│   │   │   ├── worktree.py               # Worktree management
│   │   │   └── workspace/                # Workspace operations
│   │   │       ├── setup.py
│   │   │       ├── finalization.py
│   │   │       └── git_utils.py
│   │   │
│   │   ├── implementation_plan/          # Plan management
│   │   │   ├── main.py
│   │   │   ├── plan.py
│   │   │   ├── phase.py
│   │   │   ├── subtask.py
│   │   │   └── enums.py
│   │   │
│   │   ├── integrations/                 # External integrations
│   │   │   ├── graphiti/                 # Knowledge graph
│   │   │   │   ├── memory.py             # Facade
│   │   │   │   ├── queries_pkg/          # Core logic
│   │   │   │   │   ├── graphiti.py       # Main class
│   │   │   │   │   ├── client.py         # LadybugDB
│   │   │   │   │   ├── search.py
│   │   │   │   │   └── schema.py
│   │   │   │   └── providers_pkg/        # Multi-provider
│   │   │   │       ├── factory.py
│   │   │   │       ├── llm_providers/
│   │   │   │       └── embedder_providers/
│   │   │   └── linear/                   # Linear integration
│   │   │
│   │   ├── prompts/                      # Agent prompts
│   │   │   ├── planner.md                # Planning prompt
│   │   │   ├── coder.md                  # Coding prompt
│   │   │   ├── coder_recovery.md         # Recovery prompt
│   │   │   ├── qa_reviewer.md            # QA review prompt
│   │   │   ├── qa_fixer.md               # QA fix prompt
│   │   │   ├── spec_gatherer.md          # Gathering prompt
│   │   │   ├── spec_researcher.md        # Research prompt
│   │   │   ├── spec_writer.md            # Writing prompt
│   │   │   ├── spec_critic.md            # Critique prompt
│   │   │   └── complexity_assessor.md    # Complexity prompt
│   │   │
│   │   ├── prompts_pkg/                  # Prompt loading
│   │   │   ├── prompts.py                # Main loaders
│   │   │   └── prompt_generator.py       # Dynamic generation
│   │   │
│   │   ├── qa/                           # QA system
│   │   │   ├── loop.py                   # Orchestration
│   │   │   ├── reviewer.py               # Reviewer agent
│   │   │   ├── fixer.py                  # Fixer agent
│   │   │   ├── report.py                 # Reporting
│   │   │   └── criteria.py               # Criteria checking
│   │   │
│   │   ├── runners/                      # Execution runners
│   │   │   ├── spec_runner.py            # Spec creation
│   │   │   ├── ideation_runner.py
│   │   │   ├── insights_runner.py
│   │   │   ├── roadmap_runner.py
│   │   │   └── github/                   # GitHub automation
│   │   │
│   │   ├── security/                     # Security layer
│   │   │   ├── main.py                   # Hook implementation
│   │   │   ├── hooks.py                  # Hook system
│   │   │   ├── parser.py                 # Command parsing
│   │   │   └── validators/               # Validation modules
│   │   │
│   │   ├── services/                     # Supporting services
│   │   │   ├── recovery.py               # Fault tolerance
│   │   │   └── context.py                # Context management
│   │   │
│   │   ├── spec/                         # Spec creation
│   │   │   ├── pipeline.py               # Orchestration
│   │   │   ├── complexity.py             # Assessment
│   │   │   ├── validation_strategy.py    # Validation
│   │   │   └── phases/                   # Phase implementations
│   │   │
│   │   ├── run.py                        # Main entry point
│   │   ├── spec_runner.py                # Spec entry point
│   │   └── validate_spec.py              # Validation entry
│   │
│   └── frontend/                         # Electron Frontend (657 files)
│       ├── src/
│       │   ├── main/                     # Main process
│       │   │   ├── index.ts              # Entry point
│       │   │   ├── ipc-setup.ts          # IPC orchestration
│       │   │   ├── agent/                # Agent management
│       │   │   │   ├── agent-manager.ts  # Orchestrator
│       │   │   │   ├── agent-state.ts
│       │   │   │   ├── agent-events.ts
│       │   │   │   └── agent-process.ts
│       │   │   ├── ipc-handlers/         # 25 handler modules
│       │   │   │   ├── project-handlers.ts
│       │   │   │   ├── task-handlers.ts
│       │   │   │   ├── github-handlers.ts
│       │   │   │   └── ...
│       │   │   ├── claude-profile/       # Profile management
│       │   │   │   ├── token-encryption.ts
│       │   │   │   ├── usage-monitor.ts
│       │   │   │   ├── rate-limit-manager.ts
│       │   │   │   └── profile-scorer.ts
│       │   │   ├── supabase/             # Supabase integration
│       │   │   │   ├── state-sync-service.ts
│       │   │   │   ├── agent-context-service.ts
│       │   │   │   └── resource-sync-service.ts
│       │   │   ├── terminal/             # Terminal management
│       │   │   │   ├── pty-manager.ts
│       │   │   │   └── ring-buffer.ts
│       │   │   └── event-bus/            # Event system
│       │   │       ├── event-bus.ts
│       │   │       └── adapters/         # Integration adapters
│       │   │
│       │   ├── renderer/                 # Renderer process
│       │   │   ├── App.tsx               # Root component
│       │   │   ├── main.tsx              # Entry point
│       │   │   ├── components/           # 200+ components
│       │   │   │   ├── ui/               # Radix primitives
│       │   │   │   ├── Sidebar.tsx       # Reorganized navigation
│       │   │   │   ├── ProjectOverview.tsx # NEW: Dashboard with tabs
│       │   │   │   ├── KanbanBoard.tsx
│       │   │   │   ├── TaskCreationWizard.tsx
│       │   │   │   ├── task-detail/      # 22 task files
│       │   │   │   ├── knowledge-base/   # KB components
│       │   │   │   ├── data-management/  # Schema management
│       │   │   │   ├── github-issues/
│       │   │   │   ├── github-prs/
│       │   │   │   ├── erd-canvas/
│       │   │   │   └── ...
│       │   │   ├── stores/               # 20 Zustand stores
│       │   │   │   ├── project-store.ts
│       │   │   │   ├── task-store.ts
│       │   │   │   └── github/           # 5 GitHub stores
│       │   │   ├── hooks/                # 9 custom hooks
│       │   │   └── lib/                  # Utilities
│       │   │
│       │   ├── preload/                  # Context bridge
│       │   │   ├── index.ts
│       │   │   └── api/                  # 26 API modules
│       │   │       └── modules/
│       │   │
│       │   └── shared/                   # Shared code
│       │       ├── types/                # 20 type files
│       │       ├── i18n/                 # Internationalization
│       │       │   └── locales/
│       │       │       ├── en/           # 13 files
│       │       │       └── fr/           # 13 files
│       │       └── constants/
│       │
│       ├── package.json
│       ├── electron.vite.config.ts
│       └── tailwind.config.ts
│
├── docs/                                 # Documentation
│   ├── PRD.md                           # Product Requirements
│   ├── SRSD.md                          # Software Requirements
│   ├── PROJECT_OVERVIEW.md              # This document
│   └── PERFORMANCE_OPTIMIZATION_PLAN.md
│
├── guides/                              # User guides
├── tests/                               # Test suite
├── scripts/                             # Build scripts
├── package.json                         # Root package
├── CLAUDE.md                            # Claude Code instructions
└── README.md
```

### 5.2 File Statistics

| Category                | Count           | Lines (Approx) |
| ----------------------- | --------------- | -------------- |
| **Frontend TypeScript** | 657 files       | ~120,000       |
| **Backend Python**      | ~150 core files | ~45,000        |
| **Prompts (Markdown)**  | ~15 files       | ~8,000         |
| **Tests**               | ~50 files       | ~10,000        |
| **Documentation**       | ~20 files       | ~5,000         |
| **Configuration**       | ~30 files       | ~2,000         |
| **Total**               | ~920 files      | ~190,000       |

---

## 6. Integration Guide

### 6.1 Adding a New Integration

#### Step 1: Backend Handler

```python
# apps/backend/integrations/my_service/handler.py
class MyServiceHandler:
    def __init__(self, config: dict):
        self.api_key = config.get('api_key')

    async def execute(self, params: dict) -> dict:
        # Implementation
        pass
```

#### Step 2: IPC Handler

```typescript
// apps/frontend/src/main/ipc-handlers/my-service-handlers.ts
import { ipcMain } from "electron";
import { IPC_CHANNELS } from "../../shared/constants/ipc";

export function registerMyServiceHandlers() {
  ipcMain.handle(IPC_CHANNELS.MY_SERVICE_ACTION, async (event, params) => {
    // Implementation
  });
}
```

#### Step 3: Preload API

```typescript
// apps/frontend/src/preload/api/modules/my-service-api.ts
export interface MyServiceAPI {
  doAction(params: Params): Promise<Result>;
}

export const createMyServiceAPI = (): MyServiceAPI => ({
  doAction: (params) => ipcRenderer.invoke("my-service:action", params),
});
```

#### Step 4: Type Definitions

```typescript
// apps/frontend/src/shared/types/ipc.ts
// Add to ElectronAPI interface:
myService: import("../../preload/api/modules/my-service-api").MyServiceAPI;
```

### 6.2 Adding a New Agent Tool

```python
# apps/backend/agents/tools_pkg/tools/my_tool.py
from anthropic_sdk import tool

@tool
def my_custom_tool(param1: str, param2: int) -> str:
    """Description of what this tool does.

    Args:
        param1: Description of param1
        param2: Description of param2

    Returns:
        Description of return value
    """
    # Implementation
    return result
```

Register in `agents/tools_pkg/registry.py`.

---

## 7. Roadmap

### 7.1 Completed Milestones

| Version | Milestone                 | Date    |
| ------- | ------------------------- | ------- |
| 1.0     | Initial Release           | Q1 2024 |
| 2.0     | Multi-Project Support     | Q2 2024 |
| 2.5     | GitHub/Linear Integration | Q3 2024 |
| 2.7     | Memory System (Graphiti)  | Q4 2024 |

### 7.2 Current Focus (Q1 2025)

| Priority | Feature                          | Status      |
| -------- | -------------------------------- | ----------- |
| P0       | Performance Optimizations        | ✅ Complete |
| P0       | Supabase Full Utilization        | ✅ Complete |
| P0       | **UI/UX Sidebar Reorganization** | ✅ Complete |
| P1       | Enhanced QA with Browser Testing | In Progress |
| P1       | Improved Error Recovery          | In Progress |

### 7.2.1 Recent UI/UX Improvements (December 2025)

#### Project Overview Dashboard

A new unified **Project Overview** component consolidates multiple
project-related views:

| Tab                 | Content                             |
| ------------------- | ----------------------------------- |
| **Overview**        | Project stats, status, git info     |
| **BMAD Specs**      | Business model analysis             |
| **Knowledge Base**  | Document management with categories |
| **Data Management** | Database schema and entities        |
| **ERD Canvas**      | Visual entity-relationship diagrams |

#### Sidebar Reorganization

- **Project Overview** is now the **first sidebar item** (shortcut: O)
- Consolidated BMAD, Knowledge Base, Data Management, and ERD into tabs
- Cleaner navigation with grouped functionality

#### Global Design System

New technical/cyberpunk design aesthetic in `globals.css`:

| Element         | Enhancement                              |
| --------------- | ---------------------------------------- |
| **Typography**  | h1=2xl, h2=xl, h3=lg with tracking-tight |
| **Cards**       | Glow on hover, border-primary/30         |
| **Tables**      | Monospace headers, improved spacing      |
| **Inputs**      | Focus rings, larger padding              |
| **Scrollbars**  | Custom thin, rounded                     |
| **Transitions** | 300-500ms smooth animations              |

#### Technical Utility Classes

```css
.status-indicator   /* Ping animation for status */
.section-header     /* // COMMENT_HEADER style */
.tech-card          /* Cards with glow effects */
.terminal-text      /* Monospace terminal style */
.terminal-prefix    /* $ @ ~ → prefixes */
.metric-value       /* Large bold numbers */
.hero-gradient      /* Gradient backgrounds */
```

### 7.3 Near-Term Roadmap (Q2-Q3 2025)

| Quarter | Feature                   | Description                  |
| ------- | ------------------------- | ---------------------------- |
| Q2      | **Team Collaboration**    | Real-time multi-user support |
| Q2      | **VS Code Extension**     | IDE integration              |
| Q2      | **Custom Agent Personas** | User-defined agent behaviors |
| Q3      | **Plugin Marketplace**    | Community extensions         |
| Q3      | **CI/CD Integration**     | Pipeline automation          |
| Q3      | **Self-Hosted Option**    | Enterprise deployment        |

### 7.4 Long-Term Vision (2026+)

| Category         | Feature                          |
| ---------------- | -------------------------------- |
| **Enterprise**   | SSO, audit logging, RBAC         |
| **Scalability**  | Distributed agent execution      |
| **AI Evolution** | Multi-model support, fine-tuning |
| **Ecosystem**    | API access, webhooks, SDKs       |

### 7.5 Feature Request Backlog

| Category        | Requests                                |
| --------------- | --------------------------------------- |
| **Workflow**    | Custom spec templates, batch operations |
| **UI/UX**       | Dark mode improvements, mobile view     |
| **Integration** | Jira, Asana, Notion                     |
| **AI**          | Cost estimation, time predictions       |
| **Developer**   | API for automation, CLI enhancements    |

---

## 8. Recommendations

### 8.1 Architecture Recommendations

#### High Priority

| Recommendation                 | Rationale                                         | Effort |
| ------------------------------ | ------------------------------------------------- | ------ |
| **Modularize Backend CLI**     | Current monolithic structure limits extensibility | Medium |
| **Add OpenTelemetry Tracing**  | Production observability is critical              | Medium |
| **Implement Circuit Breakers** | External API resilience                           | Low    |
| **Add Rate Limit Pooling**     | Coordinate limits across profiles                 | Medium |

#### Medium Priority

| Recommendation          | Rationale                           | Effort |
| ----------------------- | ----------------------------------- | ------ |
| **GraphQL API Layer**   | Unified API for frontend/extensions | High   |
| **Plugin Architecture** | Enable community contributions      | High   |
| **Streaming Responses** | Real-time agent output to UI        | Medium |
| **Diff-Based Updates**  | Reduce IPC payload sizes            | Medium |

### 8.2 Performance Recommendations

| Area          | Recommendation                      | Expected Impact   |
| ------------- | ----------------------------------- | ----------------- |
| **Memory**    | Implement LRU caches for KB queries | -30% memory       |
| **Startup**   | Lazy-load integrations              | -40% startup time |
| **Rendering** | Virtual scrolling for all lists     | Smooth 60fps      |
| **Network**   | Batch IPC calls where possible      | -50% IPC overhead |

### 8.3 Security Recommendations

| Priority     | Recommendation                    | Status      |
| ------------ | --------------------------------- | ----------- |
| **Critical** | Regular security audits           | Recommended |
| **High**     | Dependency vulnerability scanning | Implement   |
| **High**     | Input sanitization review         | Review      |
| **Medium**   | CSP policy hardening              | Implement   |

### 8.4 Developer Experience Recommendations

| Area              | Recommendation                      |
| ----------------- | ----------------------------------- |
| **Documentation** | API reference generation from types |
| **Testing**       | Increase unit test coverage to 80%  |
| **CI/CD**         | Add visual regression testing       |
| **Onboarding**    | Interactive tutorial for new users  |

### 8.5 Product Recommendations

| Category         | Recommendation                    | Impact          |
| ---------------- | --------------------------------- | --------------- |
| **Onboarding**   | Guided first-task experience      | +50% activation |
| **Retention**    | Weekly digest emails              | +20% retention  |
| **Growth**       | Public showcase of built projects | Viral potential |
| **Monetization** | Usage-based pricing model         | Revenue path    |

### 8.6 Technical Debt Priorities

| Debt Item                         | Risk   | Effort to Fix |
| --------------------------------- | ------ | ------------- |
| Event bus adapter type mismatches | Medium | Low           |
| Test file TypeScript errors       | Low    | Low           |
| Inconsistent error handling       | Medium | Medium        |
| Missing i18n keys                 | Low    | Low           |
| Deprecated API usage              | Medium | Medium        |

---

## Appendix A: Environment Variables Reference

```bash
# ═══════════════════════════════════════════════════════════════
# REQUIRED
# ═══════════════════════════════════════════════════════════════
CLAUDE_CODE_OAUTH_TOKEN=      # Claude SDK OAuth token

# ═══════════════════════════════════════════════════════════════
# AI & MODELS
# ═══════════════════════════════════════════════════════════════
AUTO_BUILD_MODEL=claude-sonnet-4-5-20250929  # Override default model

# ═══════════════════════════════════════════════════════════════
# MEMORY (GRAPHITI)
# ═══════════════════════════════════════════════════════════════
GRAPHITI_ENABLED=true         # Enable knowledge graph
GRAPHITI_MCP_URL=             # Graphiti MCP server URL
ANTHROPIC_API_KEY=            # For Graphiti LLM (if using Anthropic)
OPENAI_API_KEY=               # For embeddings (if using OpenAI)
OLLAMA_BASE_URL=              # Ollama server (if using Ollama)
GOOGLE_API_KEY=               # Google AI (if using Gemini)

# ═══════════════════════════════════════════════════════════════
# INTEGRATIONS
# ═══════════════════════════════════════════════════════════════
LINEAR_API_KEY=               # Linear project management
LINEAR_TEAM_KEY=              # Linear team identifier
SLACK_WEBHOOK_URL=            # Slack notifications
PERPLEXITY_API_KEY=           # Perplexity research

# ═══════════════════════════════════════════════════════════════
# BROWSER AUTOMATION (QA)
# ═══════════════════════════════════════════════════════════════
ELECTRON_MCP_ENABLED=true     # Electron app testing
ELECTRON_DEBUG_PORT=9222      # Chrome DevTools Protocol port
PLAYWRIGHT_MCP_ENABLED=       # Playwright (web testing)

# ═══════════════════════════════════════════════════════════════
# SUPABASE (CLOUD SYNC)
# ═══════════════════════════════════════════════════════════════
SUPABASE_URL=                 # Supabase project URL
SUPABASE_ANON_KEY=            # Supabase anonymous key
SUPABASE_SERVICE_ROLE_KEY=    # Supabase service role key
```

---

## Appendix B: Command Reference

```bash
# ═══════════════════════════════════════════════════════════════
# FRONTEND (from apps/frontend/)
# ═══════════════════════════════════════════════════════════════
npm run dev          # Development mode with hot reload
npm run dev:mcp      # Dev with MCP support (E2E testing)
npm run build        # Production build
npm run package      # Package for distribution
npm run lint         # ESLint check
npm run typecheck    # TypeScript check

# ═══════════════════════════════════════════════════════════════
# BACKEND (from apps/backend/)
# ═══════════════════════════════════════════════════════════════
# Spec Creation
python spec_runner.py --interactive                    # Interactive mode
python spec_runner.py --task "Add feature X"           # From task
python spec_runner.py --complexity simple              # Force complexity

# Build Execution
python run.py --spec 001                               # Run build
python run.py --spec 001 --qa                          # Run with QA
python run.py --spec 001 --followup                    # Add follow-up

# Workspace Management
python run.py --spec 001 --review                      # Review in worktree
python run.py --spec 001 --merge                       # Merge to main
python run.py --spec 001 --discard                     # Discard build

# QA
python run.py --spec 001 --qa                          # Run QA validation
python run.py --spec 001 --qa-status                   # Check QA status

# Validation
python validate_spec.py --spec-dir specs/001 --checkpoint all
```

---

_Document maintained by the XAHEEN Team_ _Last updated: December 2025_
