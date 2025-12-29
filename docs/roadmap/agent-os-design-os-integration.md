# Unified Spec-Driven Development Integration Plan

> **Objective**: Integrate five industry-leading spec-driven development methodologies into XAHEEN Agent:
> **Status**: In Progress - BMAD Integration Active
> **Branch**: `feat/bmad-integration` (https://github.com/xalatechnologies/Xala-PM-Agent/compare/develop...feat/bmad-integration)
> - **Agent OS** (Builder Methods) - 3-layer context system for spec-driven development
> - **Design OS** (Builder Methods) - Product planning & UI design workflow
> - **BMAD-METHOD** - Scale-adaptive agile AI-driven development with specialized agents
> - **GitHub Spec-Kit** - Constitution-based specification with structured clarification
> - **Anthropic Agent Harness** - Two-agent pattern for long-running autonomous coding
>
> The goal is to enable a comprehensive spec-driven development process that generates project resources, tasks, plans, and properly provides content to the Agentic workflow while preserving the existing process.

---

## Active Implementation Progress

> **Branch**: `feat/bmad-integration`
> **Last Updated**: December 19, 2025

### Completed Components

| Component | Status | Commit | Description |
|-----------|--------|--------|-------------|
| **Adapter Infrastructure** | ✅ Done | `ed8b781` | `FrameworkAdapter` ABC with factory pattern |
| **Unified Data Models** | ✅ Done | `ed8b781` | `UnifiedStatus` enum (6 states), dataclasses |
| **Status Mapping** | ✅ Done | `ed8b781` | `map_bmad_status()`, `map_native_status()` utilities |
| **Glossary Terms** | ✅ Done | `ed8b781` | TypedDict with BMAD and Native glossaries |
| **Tests** | ✅ Done | `ed8b781` | 37 tests (8 adapters + 29 models) |
| **Backend BMAD Method** | ✅ Done | `4b611e9` | Backend integration + docs |
| **BMAD Framework Draft** | ✅ Done | `bbcd55d` | Initial framework structure |

### Implementation Architecture

```
apps/backend/bmad/
├── adapters/
│   ├── __init__.py
│   ├── base.py           # FrameworkAdapter ABC
│   └── factory.py        # get_adapter(), register_adapter()
├── models/
│   ├── __init__.py
│   ├── status.py         # UnifiedStatus enum (6 states)
│   ├── checkpoint.py     # Checkpoint dataclass
│   ├── task.py           # Task dataclass
│   ├── work_unit.py      # WorkUnit dataclass
│   └── project.py        # ProjectStatus dataclass
├── glossary.py           # GlossaryTerms TypedDict
└── mapping.py            # Status mapping utilities
```

### UnifiedStatus Enum (6 States)

```python
class UnifiedStatus(Enum):
    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    REVIEW = "review"
    BLOCKED = "blocked"
    COMPLETED = "completed"
    FAILED = "failed"
```

### Related Features in Branch

| Feature | Commit | Status |
|---------|--------|--------|
| Analytics Dashboard Plan | `d948d71` | Planned (6 phases, 17 subtasks) |
| Electron Auto-Updater | `90f47f8` | ✅ Implemented |
| Feature Title Extraction | `0571cfe` | ✅ Implemented |

---

## Executive Summary

### What We're Integrating

| Methodology | Purpose | Key Concept |
|-------------|---------|-------------|
| **Agent OS** | Spec-driven development workflow | 3-Layer Context: Standards → Product → Specs |
| **Design OS** | Product planning & UI design | Vision → Roadmap → Data Model → Design → Export |
| **BMAD-METHOD** | Scale-adaptive agile AI development | 4-Phase: Analysis → Planning → Solutioning → Implementation |
| **GitHub Spec-Kit** | Constitution-based executable specs | Constitution → Specify → Clarify → Plan → Tasks → Implement |
| **Anthropic Harness** | Long-running autonomous agents | Two-Agent: Initializer → Coding Agent + Feature List + Progress File |

### Why This Matters

Our current system has:
- ✅ Knowledge Base (PRD, SRSD, ERD, UX flows)
- ✅ Spec creation pipeline
- ✅ Task planning and implementation
- ✅ QA and verification

What we're missing:
- ❌ Structured coding standards that train agents
- ❌ Design token system for consistent UI
- ❌ Section-based design workflow
- ❌ Handoff package generation for implementation
- ❌ Unified product context layer
- ❌ Scale-adaptive track selection (Quick Flow vs Full Method vs Enterprise)
- ❌ Specialized agent roles (PM, Architect, Developer, UX Designer, QA)
- ❌ Multi-agent collaboration (party mode)
- ❌ Brownfield documentation workflow
- ❌ Project constitution (governing principles)
- ❌ Structured clarification workflow before planning
- ❌ Feature branch auto-creation per spec
- ❌ Executable specifications with validation checklists
- ❌ Two-agent pattern (Initializer + Coding Agent)
- ❌ Feature list with pass/fail tracking (feature_list.json)
- ❌ Progress file for session continuity (claude-progress.txt)
- ❌ Incremental progress with git commits per feature
- ❌ Session startup ritual (pwd, read progress, verify baseline)

---

## Part 1: Current Architecture Mapping

### Existing Components → Agent OS Layers

| Agent OS Layer | Our Current Implementation | Gap |
|----------------|---------------------------|-----|
| **Layer 1: Standards** | Global memory rules (limited) | Need modular standards by specialty |
| **Layer 2: Product** | `docs/knowledge_base/prd/` | Need `mission.md`, `roadmap.md`, `tech-stack.md` |
| **Layer 3: Specs** | `.xaheen/specs/` | Good foundation, needs enhancement |

### Existing Components → Design OS Phases

| Design OS Phase | Our Current Implementation | Gap |
|-----------------|---------------------------|-----|
| **Product Vision** | PRD.md | Need structured `/product-vision` output |
| **Product Roadmap** | Implementation plan phases | Need section-based roadmap |
| **Data Model** | ERD Canvas (`erd.canvas.json`) | ✅ Already implemented |
| **Design Tokens** | Tailwind config | Need token system with AI selection |
| **Application Shell** | App.tsx, Sidebar | Need shell spec documentation |
| **Section Design** | None | Need section design workflow |
| **Export/Handoff** | Spec writer | Need design handoff package |

### Existing Components → BMAD-METHOD Phases

| BMAD Phase | Our Current Implementation | Gap |
|------------|---------------------------|-----|
| **Phase 1: Analysis** | Research view (Perplexity) | Need brainstorm, product-brief workflows |
| **Phase 2: Planning** | Spec writer, PRD | Need scale-adaptive track selection |
| **Phase 3: Solutioning** | Architecture decisions (ADRs) | Need architecture workflow, epic/story creation |
| **Phase 4: Implementation** | Coder agent, QA agent | Need sprint planning, story lifecycle |

### Existing Components → BMAD Agents

| BMAD Agent | Our Current Implementation | Gap |
|------------|---------------------------|-----|
| **Product Manager (PM)** | Spec gatherer prompt | Need dedicated PM agent persona |
| **Architect (ARC)** | Planner prompt | Need architecture-focused agent |
| **Developer (DEV)** | Coder prompt | ✅ Implemented as coder.md |
| **UX Designer (UXD)** | None | Need UX design agent |
| **Test Architect (TEA)** | QA reviewer prompt | Need test strategy agent |
| **BMad Master (BMM)** | None | Need orchestrator/routing agent |

### Scale-Adaptive Track Mapping

| BMAD Track | Story Count | Documents | Our Equivalent |
|------------|-------------|-----------|----------------|
| **Quick Flow** | 1-15 | Tech-spec only | Quick spec (spec_quick.md) |
| **BMad Method** | 10-50+ | PRD + Architecture + Epics | Full spec pipeline |
| **Enterprise Method** | 30+ | PRD + Arch + Security + DevOps + Test | Extended spec pipeline (new) |

### Existing Components → GitHub Spec-Kit Steps

| Spec-Kit Step | Our Current Implementation | Gap |
|---------------|---------------------------|-----|
| **Constitution** | Global memory rules | Need project-specific constitution.md |
| **Specify** | Spec gatherer + writer | Need intent-focused spec (what/why, not how) |
| **Clarify** | None | Need structured clarification workflow |
| **Plan** | Planner prompt | Need tech-stack separation from spec |
| **Tasks** | Task breakdown in planner | Need dependency markers, parallel execution [P] |
| **Implement** | Coder agent | Need feature branch auto-creation |

### Key Concepts from GitHub Spec-Kit

| Concept | Description | Integration Point |
|---------|-------------|-------------------|
| **Constitution** | Project governing principles (code quality, testing, UX, perf) | `.xaheen/constitution.md` |
| **Executable Specs** | Specs that directly generate implementation | Enhanced spec writer |
| **Clarification Loop** | Structured Q&A before planning | New `/speckit.clarify` command |
| **Feature Branches** | Auto-create branch per spec (e.g., `001-feature-name`) | Git integration |
| **Validation Checklist** | Review & acceptance criteria in spec | Acceptance scoreboard enhancement |
| **Research Phase** | Tech stack research with web search | Perplexity integration |

### Existing Components → Anthropic Agent Harness

| Harness Concept | Our Current Implementation | Gap |
|-----------------|---------------------------|-----|
| **Initializer Agent** | Spec writer (partial) | Need dedicated init agent for environment setup |
| **Coding Agent** | Coder prompt | Need session continuity improvements |
| **Feature List (JSON)** | Acceptance scoreboard | Need pass/fail tracking per feature |
| **Progress File** | Session summaries | Need `claude-progress.txt` per spec |
| **Git Commits** | Manual | Need auto-commit per feature completion |
| **Startup Ritual** | None | Need pwd → read progress → verify baseline flow |

### Key Concepts from Anthropic Agent Harness

| Concept | Description | Integration Point |
|---------|-------------|-------------------|
| **Two-Agent Pattern** | Initializer sets up env, Coding agent makes progress | Enhance spec pipeline with init phase |
| **Feature List JSON** | All features marked pass/fail, never deleted | `feature_list.json` in spec directory |
| **Progress File** | Human-readable log of what each session did | `claude-progress.txt` per spec |
| **Incremental Progress** | One feature at a time, commit after each | Task-by-task execution with git commits |
| **Clean State Rule** | Code mergeable after each session | QA gate before session end |
| **Startup Ritual** | pwd → read progress → git log → verify baseline | Session startup hook |
| **Defense-in-Depth** | Sandbox + filesystem restrictions + bash allowlist | Existing security model |
| **Browser Testing** | Puppeteer MCP for end-to-end verification | Existing Playwright MCP integration |

### Long-Running Agent Problem & Solutions

| Problem | Anthropic's Solution | Our Integration |
|---------|---------------------|-----------------|
| **One-shotting** | Feature list forces incremental work | Task breakdown with pass/fail tracking |
| **Premature completion** | All features must pass before done | Acceptance scoreboard gates |
| **Lost context** | Progress file + git history | Session summaries + progress file |
| **Broken state** | Verify baseline before new work | Startup ritual with smoke tests |
| **Undocumented changes** | Commit with descriptive messages | Auto-commit with task reference |

---

## Part 2: Integration Architecture

### New Folder Structure

```
project-root/
├── .xaheen/
│   ├── constitution.md               # Project principles (Spec-Kit)
│   ├── standards/                    # Layer 1: Standards (Agent OS)
│   │   ├── global/
│   │   │   └── tech-stack.md
│   │   ├── frontend/
│   │   │   ├── react-patterns.md
│   │   │   ├── component-structure.md
│   │   │   ├── state-management.md
│   │   │   └── styling.md
│   │   ├── backend/
│   │   │   ├── api-patterns.md
│   │   │   ├── error-handling.md
│   │   │   └── database.md
│   │   └── testing/
│   │       ├── unit-tests.md
│   │       ├── e2e-tests.md
│   │       └── coverage.md
│   │
│   ├── product/                      # Layer 2: Product (NEW)
│   │   ├── mission.md                # Product vision and target users
│   │   ├── roadmap.md                # Section-based feature roadmap
│   │   ├── tech-stack.md             # Technology choices
│   │   ├── data-model/
│   │   │   └── data-model.md         # Conceptual entity model
│   │   ├── design/
│   │   │   ├── tokens.json           # Design tokens (colors, typography)
│   │   │   └── shell-spec.md         # Application shell specification
│   │   └── sections/                 # Per-section design specs
│   │       ├── dashboard/
│   │       │   ├── spec.md
│   │       │   ├── sample-data.json
│   │       │   └── screenshots/
│   │       └── settings/
│   │           ├── spec.md
│   │           └── sample-data.json
│   │
│   └── specs/                        # Layer 3: Specs (ENHANCED)
│       └── 001-feature-name/         # Numbered feature branch (Spec-Kit)
│           ├── spec.md               # Functional specification (what/why)
│           ├── clarifications.md     # Structured Q&A (Spec-Kit)
│           ├── research.md           # Tech research (Spec-Kit)
│           ├── plan.md               # Technical implementation plan
│           ├── tasks.md              # Task breakdown with [P] markers
│           ├── feature_list.json     # Pass/fail tracking (Anthropic Harness)
│           ├── claude-progress.txt   # Session progress log (Anthropic Harness)
│           ├── init.sh               # Environment setup script (Anthropic Harness)
│           ├── data-model.md         # Data model for this feature
│           ├── visuals/              # Mockups, wireframes
│           ├── acceptance_scoreboard.json
│           ├── contracts/            # API specs (Spec-Kit)
│           │   ├── api-spec.json
│           │   └── events-spec.md
│           └── handoff/              # Design handoff package (Design OS)
│               ├── components.tsx
│               ├── types.ts
│               └── sample-data.ts
│
└── docs/knowledge_base/              # Existing KB (unchanged)
    ├── prd/
    ├── requirements/
    ├── data/
    └── ui-ux/
```

---

## Part 3: Unified Spec-Driven Workflow

### The Unified Workflow: All Four Methodologies Combined

This unified workflow combines the best of all four methodologies:
- **GitHub Spec-Kit**: Constitution, clarification loop, executable specs
- **Design OS**: Product planning and UI design (front-loaded)
- **Agent OS**: 3-layer context and spec-driven implementation
- **BMAD-METHOD**: Scale-adaptive tracks and specialized agents

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    PHASE 0: PROJECT INITIALIZATION                           │
│            (Spec-Kit Constitution + Design OS + Agent OS)                    │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  /speckit.constitution → constitution.md (governing principles)             │
│     • Code quality standards                                                 │
│     • Testing requirements                                                   │
│     • UX consistency guidelines                                              │
│     • Performance requirements                                               │
│                                                                              │
│  /product-vision       → mission.md (product identity)                      │
│  /product-roadmap      → roadmap.md (section-based features)                │
│  /data-model           → data-model.md (entities & relationships)           │
│  /design-tokens        → tokens.json (colors, typography, spacing)          │
│  /design-shell         → shell-spec.md + AppShell components                │
│  /init-standards       → standards/ (coding standards by specialty)         │
│                                                                              │
│  Output: Constitution + Product context + Standards for all agents          │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                    PHASE 1: TRACK SELECTION (BMAD)                           │
│                   Scale-Adaptive Intelligence                                │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  /workflow-init → Analyze project goal and recommend track:                 │
│                                                                              │
│  ┌─────────────┐   ┌─────────────────┐   ┌──────────────────┐               │
│  │ QUICK FLOW  │   │  BMAD METHOD    │   │ ENTERPRISE METHOD│               │
│  │ (1-15 tasks)│   │  (10-50+ tasks) │   │   (30+ tasks)    │               │
│  ├─────────────┤   ├─────────────────┤   ├──────────────────┤               │
│  │ • Bug fixes │   │ • New features  │   │ • Multi-tenant   │               │
│  │ • Small add │   │ • New modules   │   │ • Compliance     │               │
│  │ • Enhance   │   │ • Integrations  │   │ • Mission-crit   │               │
│  ├─────────────┤   ├─────────────────┤   ├──────────────────┤               │
│  │ Tech-spec   │   │ PRD + Arch +    │   │ PRD + Arch +     │               │
│  │ only        │   │ Epics/Stories   │   │ Security + DevOps│               │
│  └─────────────┘   └─────────────────┘   └──────────────────┘               │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                    ┌───────────────┼───────────────┐
                    ▼               ▼               ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│               PHASE 2: ANALYSIS (Optional - BMAD Phase 1)                    │
│                      Agents: Analyst, PM, Researcher                         │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  /brainstorm       → Explore solution space with AI                         │
│  /research         → Deep research via Perplexity API                       │
│  /product-brief    → High-level product brief for greenfield                │
│  /document-project → Brownfield: Document existing codebase (CRITICAL)      │
│                                                                              │
│  Skip if: Quick Flow with clear requirements                                 │
│  Required for: Enterprise Method, complex brownfield                         │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                 PHASE 3: PLANNING (BMAD Phase 2 + Agent OS)                  │
│                       Agents: PM, Architect, UX Designer                     │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ALL TRACKS - Create feature branch:                                        │
│    git checkout -b 001-feature-name  (auto-created per spec)                │
│                                                                              │
│  QUICK FLOW:                                                                 │
│    /speckit.specify → spec.md (what/why, not tech stack)                    │
│    /tech-spec       → Technical specification (implementation-focused)      │
│                                                                              │
│  BMAD METHOD / ENTERPRISE:                                                   │
│    /speckit.specify → spec.md (functional requirements)                     │
│    /speckit.clarify → clarifications.md (structured Q&A loop)               │
│    /prd             → PRD with FRs, NFRs, acceptance criteria               │
│    /shape-spec      → Shape requirements (Agent OS)                         │
│    /write-spec      → Generate detailed specification                       │
│    /ux-design       → UX flows and wireframes (if UI)                       │
│                                                                              │
│  ENTERPRISE ONLY:                                                            │
│    /security-spec   → Security architecture and threat model                │
│    /devops-spec     → CI/CD and infrastructure planning                     │
│    /test-strategy   → Comprehensive test approach                           │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│               PHASE 4: SOLUTIONING (BMAD Phase 3 + Design OS)                │
│                    Agents: Architect, UX Designer, DevOps                    │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  /speckit.plan     → plan.md (tech stack + architecture decisions)          │
│  /speckit.research → research.md (tech stack research via Perplexity)       │
│  /architecture     → System design, data models, integrations               │
│  /shape-section    → Design section scope (Design OS)                       │
│  /sample-data      → Generate realistic sample data                         │
│  /design-screen    → AI-assisted screen design                              │
│  /speckit.tasks    → tasks.md with [P] parallel markers + dependencies      │
│  /create-epics     → Group tasks into epics with stories                    │
│  /impl-readiness   → Validate readiness + checklist review                  │
│                                                                              │
│  Output: Plan + Architecture + Tasks + Design handoff package               │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│              PHASE 5: IMPLEMENTATION (BMAD Phase 4 + Agent OS)               │
│                    Agents: Developer, Test Architect, QA                     │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  /sprint-planning    → Plan sprint with prioritized stories                 │
│  /speckit.implement  → Execute tasks from tasks.md (respects [P] markers)   │
│  /dev-story          → Implement single story with standards context        │
│  /implement-tasks    → Execute tasks with Agent OS standards injection      │
│  /orchestrate-tasks  → Delegate to specialized sub-agents                   │
│  /code-review        → Automated code review against constitution           │
│  /run-tests          → Execute test suite                                   │
│  /qa-review          → QA verification with acceptance scoreboard           │
│  /speckit.checklist  → Validate against review & acceptance checklist       │
│                                                                              │
│  Loop: Task → Implement → Review → Test → Validate → Next Task              │
│  On completion: Merge feature branch, update roadmap status                 │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Part 4: Implementation Phases

### Phase 7A: Standards Infrastructure (2-3 days) - Agent OS

#### 7A.1 Create Standards Management System

- [ ] Create `apps/backend/standards/` module
  - [ ] `standards_loader.py` - Load and compile standards by specialty
  - [ ] `standards_injector.py` - Inject relevant standards into prompts
  - [ ] `standards_validator.py` - Validate standards format
- [ ] Create default standards templates:
  - [ ] `templates/standards/global/tech-stack.md`
  - [ ] `templates/standards/frontend/react-patterns.md`
  - [ ] `templates/standards/frontend/component-structure.md`
  - [ ] `templates/standards/backend/api-patterns.md`
  - [ ] `templates/standards/testing/unit-tests.md`

#### 7A.2 Integrate Standards into Existing Prompts

- [ ] Update `prompts/planner.md`:
  - [ ] Add Phase 0.3: Load relevant standards for task type
  - [ ] Reference standards in implementation guidance
- [ ] Update `prompts/coder.md`:
  - [ ] Add standards context injection point
  - [ ] Add "verify against standards" step
- [ ] Update `prompts/qa_reviewer.md`:
  - [ ] Add standards compliance check

#### 7A.3 Standards UI in Frontend

- [ ] Add Standards view to Sidebar (`standards` view)
- [ ] Create `StandardsManager.tsx` component:
  - [ ] Browse standards by category (global, frontend, backend, testing)
  - [ ] Edit/create standards with markdown editor
  - [ ] Import standards from templates
  - [ ] Export standards package

---

### Phase 7B: Product Context Layer (2-3 days)

#### 7B.1 Create Product Context Module

- [ ] Create `apps/backend/product/` module
  - [ ] `product_context.py` - Load and manage product context
  - [ ] `mission_generator.py` - AI-assisted mission statement generation
  - [ ] `roadmap_manager.py` - Section-based roadmap management

#### 7B.2 Product Planning Commands

- [ ] Implement `/plan-product` workflow:
  - [ ] Interactive product vision gathering
  - [ ] Generate `mission.md`, `roadmap.md`, `tech-stack.md`
  - [ ] Store in `.xaheen/product/`

#### 7B.3 Product Context Integration

- [ ] Update spec pipeline to load product context:
  - [ ] `spec/phases/product_context.py`
  - [ ] Inject mission, roadmap, tech-stack into spec writing
- [ ] Update KB context loader to include product layer

---

### Phase 7C: Design System Integration (3-4 days)

#### 7C.1 Design Tokens System

- [ ] Create `apps/backend/design/` module
  - [ ] `tokens_generator.py` - AI-assisted design token generation
  - [ ] `tokens_exporter.py` - Export to Tailwind config, CSS variables
- [ ] Create design token templates:
  - [ ] Color palette options (professional, vibrant, minimal)
  - [ ] Typography scale options
  - [ ] Spacing/sizing tokens

#### 7C.2 Application Shell Designer

- [ ] Implement `/design-shell` workflow:
  - [ ] Shell pattern selection (sidebar, top-nav, minimal)
  - [ ] Navigation structure definition
  - [ ] Generate shell specification + React components

#### 7C.3 Section Design Workflow

- [ ] Implement section design commands:
  - [ ] `/shape-section` - Define section scope and requirements
  - [ ] `/sample-data` - Generate realistic sample data with types
  - [ ] `/design-screen` - AI-assisted screen design generation

#### 7C.4 Design UI in Frontend

- [ ] Add Design view to Sidebar (`design` view)
- [ ] Create `DesignStudio.tsx` component:
  - [ ] Tabs: Tokens, Shell, Sections
  - [ ] Visual token editor (color pickers, typography preview)
  - [ ] Section design preview with live components
  - [ ] Export handoff package

---

### Phase 7D: Enhanced Spec Pipeline (2-3 days)

#### 7D.1 Shape Spec Enhancement

- [ ] Update `prompts/spec_gatherer.md`:
  - [ ] Add visual assets collection step
  - [ ] Add similar feature reference finder
  - [ ] Add scope boundary documentation
- [ ] Create `spec/phases/shape_spec.py`:
  - [ ] Interactive shaping workflow
  - [ ] Visual reference management
  - [ ] Scope documentation

#### 7D.2 Write Spec Enhancement

- [ ] Update `prompts/spec_writer.md`:
  - [ ] Inject product context (mission, roadmap)
  - [ ] Inject relevant standards
  - [ ] Inject design tokens and section specs
- [ ] Create handoff package generator:
  - [ ] Extract component specifications
  - [ ] Generate TypeScript types
  - [ ] Generate sample data

#### 7D.3 Task Creation Enhancement

- [ ] Update task breakdown to include:
  - [ ] Database tasks
  - [ ] Backend tasks
  - [ ] Frontend tasks
  - [ ] Testing tasks
- [ ] Add task orchestration support:
  - [ ] Group tasks by specialty
  - [ ] Generate targeted prompts per group

---

### Phase 7E: BMAD Scale-Adaptive System (3-4 days)

#### 7E.1 Track Selection Engine

- [ ] Create `apps/backend/bmad/` module
  - [ ] `track_selector.py` - Analyze project and recommend track
  - [ ] `workflow_router.py` - Route to appropriate workflow based on track
  - [ ] `complexity_analyzer.py` - Estimate story count and complexity
- [ ] Implement track selection UI:
  - [ ] Add `/workflow-init` command in task creation
  - [ ] Display track comparison (Quick Flow vs BMad vs Enterprise)
  - [ ] Allow manual override with justification

#### 7E.2 Specialized Agent Personas

- [ ] Create agent persona templates in `prompts/agents/`:
  - [ ] `pm_agent.md` - Product Manager persona
  - [ ] `architect_agent.md` - System Architect persona
  - [ ] `ux_designer_agent.md` - UX Designer persona
  - [ ] `test_architect_agent.md` - Test Architect persona
  - [ ] `devops_agent.md` - DevOps Engineer persona
  - [ ] `orchestrator_agent.md` - BMad Master (routing/coordination)
- [ ] Integrate personas into existing prompts:
  - [ ] Update `spec_gatherer.md` to use PM persona
  - [ ] Update `planner.md` to use Architect persona
  - [ ] Update `qa_reviewer.md` to use Test Architect persona

#### 7E.3 Multi-Agent Collaboration (Party Mode)

- [ ] Create `apps/backend/bmad/party_mode.py`:
  - [ ] Compose agent teams for complex tasks
  - [ ] Coordinate handoffs between agents
  - [ ] Merge outputs from multiple agents
- [ ] Implement party mode workflows:
  - [ ] Strategic planning party (PM + Architect + UX)
  - [ ] Implementation party (Dev + Test + QA)
  - [ ] Review party (Architect + Security + DevOps)

#### 7E.4 Brownfield Documentation Workflow

- [ ] Create `/document-project` command:
  - [ ] Scan existing codebase structure
  - [ ] Detect tech stack and patterns
  - [ ] Generate brownfield context document
  - [ ] Identify integration points for new features
- [ ] Update spec pipeline for brownfield:
  - [ ] Load brownfield context in spec writing
  - [ ] Reference existing patterns in task generation
  - [ ] Validate against existing architecture

---

### Phase 7F: GitHub Spec-Kit Integration (2-3 days)

#### 7F.1 Constitution System

- [ ] Create `apps/backend/speckit/` module
  - [ ] `constitution_manager.py` - Manage project constitution
  - [ ] `clarification_engine.py` - Structured clarification workflow
  - [ ] `spec_validator.py` - Validate specs against constitution
- [ ] Implement `/speckit.constitution` command:
  - [ ] Interactive constitution creation
  - [ ] Code quality standards section
  - [ ] Testing requirements section
  - [ ] UX consistency guidelines section
  - [ ] Performance requirements section
  - [ ] Store in `.xaheen/constitution.md`

#### 7F.2 Clarification Workflow

- [ ] Implement `/speckit.clarify` command:
  - [ ] Sequential coverage-based questioning
  - [ ] Record answers in `clarifications.md`
  - [ ] Block planning until clarification complete (or explicitly skipped)
- [ ] Add clarification UI in task creation:
  - [ ] Show clarification questions
  - [ ] Allow user to answer inline
  - [ ] Track clarification status

#### 7F.3 Spec-Kit Commands Integration

- [ ] Implement remaining Spec-Kit commands:
  - [ ] `/speckit.specify` - Create functional spec (what/why)
  - [ ] `/speckit.plan` - Technical implementation plan
  - [ ] `/speckit.tasks` - Task breakdown with [P] markers
  - [ ] `/speckit.implement` - Execute tasks respecting dependencies
  - [ ] `/speckit.checklist` - Validate against acceptance criteria
- [ ] Feature branch auto-creation:
  - [ ] Auto-create branch on spec creation (e.g., `001-feature-name`)
  - [ ] Track spec number sequence
  - [ ] Auto-merge on completion

#### 7F.4 Research Integration

- [ ] Connect `/speckit.research` to Perplexity API:
  - [ ] Tech stack research
  - [ ] Best practices lookup
  - [ ] Version compatibility checks
- [ ] Store research in `research.md` per spec

---

### Phase 7G: Anthropic Agent Harness Integration (3-4 days)

#### 7G.1 Two-Agent Pattern Implementation

- [ ] Create `apps/backend/harness/` module
  - [ ] `initializer_agent.py` - First session environment setup
  - [ ] `coding_agent.py` - Incremental progress agent
  - [ ] `session_manager.py` - Session continuity management
  - [ ] `feature_tracker.py` - Pass/fail feature tracking
- [ ] Implement Initializer Agent:
  - [ ] Generate `feature_list.json` from spec/tasks
  - [ ] Create `init.sh` setup script
  - [ ] Initialize `claude-progress.txt`
  - [ ] Initial git commit with structure

#### 7G.2 Feature List with Pass/Fail Tracking

- [ ] Create `feature_list.json` schema:
  ```json
  {
    "category": "functional|ui|integration|performance",
    "description": "Feature description",
    "steps": ["Step 1", "Step 2"],
    "passes": false,
    "lastTestedAt": null,
    "evidence": null
  }
  ```
- [ ] Implement feature tracking rules:
  - [ ] Features can only be marked as passing, never deleted
  - [ ] Strongly-worded prompts prevent modification
  - [ ] JSON format (less likely to be inappropriately changed)
- [ ] Connect to acceptance scoreboard

#### 7G.3 Progress File & Session Continuity

- [ ] Implement `claude-progress.txt` management:
  - [ ] Append-only log of session activities
  - [ ] What was worked on
  - [ ] What was completed
  - [ ] What's next
  - [ ] Any blockers or issues
- [ ] Session startup ritual:
  - [ ] Run `pwd` to confirm directory
  - [ ] Read `claude-progress.txt`
  - [ ] Read `feature_list.json`
  - [ ] Run `git log --oneline -20`
  - [ ] Run `init.sh` to start dev server
  - [ ] Verify baseline functionality before new work

#### 7G.4 Incremental Progress & Clean State

- [ ] Implement one-feature-at-a-time execution:
  - [ ] Pick highest priority failing feature
  - [ ] Implement feature
  - [ ] Test feature (browser automation)
  - [ ] Mark as passing if tests pass
  - [ ] Git commit with descriptive message
  - [ ] Update progress file
- [ ] Clean state validation:
  - [ ] No half-implemented features
  - [ ] Code is mergeable quality
  - [ ] All tests pass
  - [ ] Progress documented

#### 7G.5 Browser Testing Integration

- [ ] Leverage existing Playwright MCP:
  - [ ] End-to-end testing before marking feature complete
  - [ ] Test as a human user would
  - [ ] Screenshot evidence for passes
- [ ] Baseline verification:
  - [ ] Run smoke tests before starting new feature
  - [ ] Fix existing bugs before adding new code

---

### Phase 7H: Ideation Backlog Integration (1-2 days)

#### 7H.1 Connect to Ideation

- [ ] Add "Create from Design" action in Ideation view:
  - [ ] Import section specs as ideation items
  - [ ] Link design sections to backlog items
- [ ] Add design status to ideation items:
  - [ ] Not designed
  - [ ] Design in progress
  - [ ] Design complete
  - [ ] Ready for implementation

#### 7F.2 Roadmap-to-Backlog Pipeline

- [ ] Auto-generate backlog items from roadmap sections
- [ ] Sync section priority with backlog priority
- [ ] Track design → spec → implementation flow

---

### Phase 7G: UI Enhancements (2-3 days)

#### 7G.1 Unified Project Initialization Wizard

- [ ] Create `ProjectInitWizard.tsx`:
  - [ ] Step 1: Product Vision (name, description, problems, features)
  - [ ] Step 2: Product Roadmap (define 3-5 sections)
  - [ ] Step 3: Tech Stack Selection
  - [ ] Step 4: Design Tokens (colors, typography)
  - [ ] Step 5: Shell Pattern Selection
  - [ ] Generates all product context files

#### 7G.2 Design Preview Panel

- [ ] Add live preview for design components
- [ ] Show shell with current tokens applied
- [ ] Preview section screens with sample data

#### 7G.3 Handoff Package Viewer

- [ ] View generated components
- [ ] Copy code snippets
- [ ] Download full handoff package

---

## Part 5: Standards Templates

### Frontend Standards Example

```markdown
# React Component Structure

## File Organization
- One component per file
- Use PascalCase for component files: `UserProfile.tsx`
- Co-locate related files: `UserProfile.tsx`, `UserProfile.test.tsx`

## Component Structure
```tsx
// 1. Imports (external, then internal, then types)
import React from 'react';
import { cn } from '@/lib/utils';
import type { UserProfileProps } from './types';

// 2. Types (if not in separate file)
interface Props extends UserProfileProps {
  className?: string;
}

// 3. Component
export function UserProfile({ user, className }: Props): JSX.Element {
  // Hooks first
  const [isLoading, setIsLoading] = useState(false);
  
  // Handlers
  const handleClick = useCallback(() => {
    // ...
  }, []);
  
  // Early returns
  if (!user) return null;
  
  // Render
  return (
    <div className={cn('user-profile', className)}>
      {/* ... */}
    </div>
  );
}
```

## Naming Conventions
- Components: PascalCase (`UserProfile`)
- Hooks: camelCase with `use` prefix (`useUserData`)
- Event handlers: `handle` prefix (`handleClick`)
- Boolean props: `is`/`has`/`should` prefix (`isLoading`)
```

### Backend Standards Example

```markdown
# API Endpoint Patterns

## Route Structure
- Use kebab-case for URLs: `/api/user-profiles`
- Use plural nouns for resources: `/users`, `/projects`
- Nest related resources: `/projects/:id/tasks`

## Response Format
```json
{
  "success": true,
  "data": { ... },
  "meta": {
    "page": 1,
    "total": 100
  }
}
```

## Error Handling
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Email is required",
    "details": [
      { "field": "email", "message": "Required" }
    ]
  }
}
```

## Status Codes
- 200: Success
- 201: Created
- 400: Validation error
- 401: Unauthorized
- 403: Forbidden
- 404: Not found
- 500: Server error
```

---

## Part 6: Design Tokens Template

```json
{
  "colors": {
    "primary": {
      "50": "#f0f9ff",
      "100": "#e0f2fe",
      "500": "#0ea5e9",
      "600": "#0284c7",
      "700": "#0369a1"
    },
    "neutral": {
      "50": "#fafafa",
      "100": "#f4f4f5",
      "200": "#e4e4e7",
      "800": "#27272a",
      "900": "#18181b"
    },
    "success": "#22c55e",
    "warning": "#f59e0b",
    "error": "#ef4444"
  },
  "typography": {
    "fontFamily": {
      "sans": "Inter, system-ui, sans-serif",
      "mono": "JetBrains Mono, monospace"
    },
    "fontSize": {
      "xs": "0.75rem",
      "sm": "0.875rem",
      "base": "1rem",
      "lg": "1.125rem",
      "xl": "1.25rem",
      "2xl": "1.5rem"
    }
  },
  "spacing": {
    "xs": "0.25rem",
    "sm": "0.5rem",
    "md": "1rem",
    "lg": "1.5rem",
    "xl": "2rem"
  },
  "borderRadius": {
    "sm": "0.25rem",
    "md": "0.375rem",
    "lg": "0.5rem",
    "full": "9999px"
  }
}
```

---

## Part 7: Success Metrics

### Adoption Metrics
- [ ] Standards coverage: % of code areas with defined standards
- [ ] Product context completeness: All required docs created
- [ ] Design tokens usage: % of UI using token values

### Quality Metrics
- [ ] Agent output consistency: Reduced fix-it cycles
- [ ] Standards compliance: QA pass rate on first review
- [ ] Design fidelity: UI matches design specs

### Efficiency Metrics
- [ ] Spec-to-implementation time reduction
- [ ] Reduced prompt iterations per feature
- [ ] Handoff package completeness

---

## Part 8: Migration Path

### For Existing Projects

1. **Run Product Planning** (one-time):
   ```
   /plan-product → Generate mission.md, roadmap.md, tech-stack.md
   ```

2. **Initialize Standards**:
   - Import default standards templates
   - Customize for project patterns
   - Run standards audit on existing code

3. **Design Existing UI**:
   - Document current design tokens
   - Create shell specification from existing navigation
   - Create section specs for existing features

4. **Continue with Enhanced Workflow**:
   - New features use full Design OS → Agent OS flow
   - Existing features get specs retroactively as they're modified

---

## Definition of Done

- [ ] Standards infrastructure implemented and documented
- [ ] Product context layer integrated into spec pipeline
- [ ] Design token system with UI editor
- [ ] Section design workflow functional
- [ ] Handoff package generation working
- [ ] Project initialization wizard complete
- [ ] Ideation backlog connected to design sections
- [ ] All prompts updated with 3-layer context injection
- [ ] Migration guide for existing projects
- [ ] Documentation and examples complete
