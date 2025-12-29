# Step-by-step implementation plan (with checklists)

## Guiding principles

- Preserve existing invariants:
  - Claude Agent SDK remains the primary runtime for the coding agent.
  - Bash remains allowlisted via `bash_security_hook`.
  - Worktree isolation remains default.
- Prefer **additive** changes with flags.
- Make progress measurable via artifacts and logs.

---

## Phase 0 — Project knowledge base (versioned) and design artifacts (1–3 days)

### 1. Establish a versioned knowledge base ✅ COMPLETE

- [x] Create `docs/knowledge_base/` as the project source of truth
- [x] Add stable templates:
  - [x] `docs/knowledge_base/prd/PRD.md`
  - [x] `docs/knowledge_base/requirements/SRSD.md`
  - [x] `docs/knowledge_base/ui-ux/UX_FLOWS.md`
  - [x] `docs/knowledge_base/ui-ux/IA.md`
  - [x] `docs/knowledge_base/ui-ux/COMPONENTS.md`
  - [x] `docs/knowledge_base/decisions/ADR-TEMPLATE.md`

### 2. Data model artifacts ✅ COMPLETE

- [x] Establish ERD files (even before the canvas exists):
  - [x] `docs/knowledge_base/data/ERD.md`
  - [x] `docs/knowledge_base/data/erd.canvas.json` (source of truth for the canvas)
  - [x] `docs/knowledge_base/data/schema.prisma` (generated export)
  - [x] `docs/knowledge_base/data/erd.mmd` (generated export)
- [x] Adopt a single canonical export target (Prisma schema)

### 3. Knowledge Base Management UI ✅ COMPLETE (Dec 2024)

- [x] Add Knowledge Base view to Electron app sidebar
- [x] Implement file management (list, read, write, delete)
- [x] Add upload functionality with native file dialog
- [x] Add AI document conversion (converts to proper PRD/SRSD format)
- [x] Add vector embeddings for semantic search (Ollama/OpenAI)
- [x] Add semantic search across all KB documents

### 4. Integrate KB into spec creation and planning ✅ COMPLETE (Dec 2024)

- [x] Add a spec pipeline phase that:
  - [x] Created `apps/backend/spec/phases/kb_context.py`
  - [x] load_kb_context_for_spec() loads KB docs for spec writer
  - [x] generate_kb_context_prompt() creates prompt injection
  - [x] save_kb_context_to_spec() persists context to spec dir
  - [x] Integrated into phase_spec_writing() in spec_phases.py
- [x] Update planning prompts to:
  - [x] reference SRSD requirement IDs (FR-XXX, NFR-XXX)
  - [x] reference UX flow IDs (FLOW-XXX)
  - [x] reference ERD entity IDs (ENTITY-XXX)
  - [x] Added Phase 0.5 to planner.md for KB context loading

---

## Phase 1 — Harness artifacts and reliability (1–3 days)

### 1. Acceptance scoreboard JSON 

- [x] Decide file name and location per spec:
  - [x] `acceptance_scoreboard.json` (recommended)
- [x] Add schema (id/category/description/steps/passes/evidence)
  - [x] Created `apps/frontend/src/shared/types/scoreboard.ts`
  - [x] Created template: `docs/knowledge_base/templates/acceptance-scoreboard.json`
- [x] Generate it during spec creation (after requirements + context)
  - [x] Created `apps/backend/planner_lib/scoreboard.py`
  - [x] Integrated into `generate_implementation_plan()` function
- [x] Update planner prompt to reference scoreboard entries
  - [x] Added Phase 0.5: Load KB context (PRD, SRSD, ERD, UX flows)
  - [x] Added Phase 3.7: Create acceptance_scoreboard.json
- [x] Update QA reviewer prompt to require scoreboard evidence
  - [x] Added acceptance_scoreboard.json to context loading
  - [x] Added scoreboard verification instructions
- [x] Enforce "only flip passes" rule in prompts

### 2. Canonical progress log 

- [x] Create template: `docs/knowledge_base/templates/claude-progress.md`
- [x] Create `claude-progress.txt` per spec automatically
  - [x] Implemented in `apps/backend/planner_lib/scoreboard.py`
- [x] Append per session:
  - [x] what changed
  - [x] commands run
  - [x] current status
  - [x] next recommended action

### 3. Session summary metadata ✅ COMPLETE (Dec 2024)

- [x] Write `session_summary/session_<n>.json`
  - [x] model + thinking budget
  - [x] tool counts
  - [x] elapsed time
  - [x] subtask id
  - [x] completion status
  - [x] blocked command reasons
- [x] Created `apps/backend/planner_lib/session_summary.py`
  - [x] SessionSummary dataclass with full metadata
  - [x] SessionTracker class for session lifecycle
  - [x] Analytics aggregation for trend analysis

### 4. ERD canvas editor (MVP) ✅ COMPLETE (Dec 2024)

- [x] Add an ERD Canvas to the Electron app with:
  - [x] entities/tables and fields
  - [x] relationships with cardinalities
  - [x] drag/drop layout, pan/zoom, snap/grid
  - [x] undo/redo
  - [x] autosave
- [x] Persist canonical state to:
  - [x] `docs/knowledge_base/data/erd.canvas.json`
- [x] Generate exports:
  - [x] `docs/knowledge_base/data/schema.prisma`
  - [x] `docs/knowledge_base/data/erd.mmd`
- [x] Add validations:
  - [x] FK references PK/unique
  - [x] join table modeling for many-to-many
- [x] Add AI ERD generation:
  - [x] Upload markdown/text files to generate ERD
  - [x] Claude-powered entity extraction
  - [x] Auto-layout generation

---

## Phase 2 — Testing upgrades + Playwright MCP (2–5 days)

### 1. Playwright MCP integration ✅ COMPLETE (Dec 2024)

- [x] Choose MCP server package/implementation
  - [x] Using `@anthropic-ai/mcp-playwright`
- [x] Add env flags:
  - [x] `PLAYWRIGHT_MCP_ENABLED=true`
- [x] Add tool list + server config in `core/client.py`
  - [x] Added PLAYWRIGHT_TOOLS list with 12 browser automation tools
  - [x] Added is_playwright_mcp_enabled() function
  - [x] Added playwright MCP server configuration
- [x] Gate to QA agents only
  - [x] Updated _get_qa_mcp_tools() in permissions.py
- [x] Update QA prompts to prefer Playwright for web frontends
  - [x] Added Phase 4.0: Browser automation tool selection
  - [x] Documented Playwright MCP tools with descriptions

### 2. Smoke test scripts ✅ COMPLETE (Dec 2024)

- [x] Generate `scripts/smoke_test.sh` for detected project types
  - [x] Created `apps/backend/planner_lib/smoke_tests.py`
  - [x] detect_project_type(): detects Node/Python/Go/Rust projects
  - [x] generate_smoke_test_script(): creates project-specific smoke tests
  - [x] Supports: Next.js, React, Vue, Svelte, Electron, NestJS, FastAPI, Django
- [x] Add harness behavior:
  - [x] run_smoke_test_harness() runs at session start
  - [x] should_run_smoke_tests() checks if tests should run (hourly cooldown)
  - [x] Integrated into agents/coder.py at session start
  - [x] Results saved to .xaheen/smoke_test_result.json
  - [ ] if failing, fix baseline before new features

### 3. Test command discovery artifact ✅ COMPLETE (Dec 2024)

- [x] Generate `.xaheen/test_commands.json`
  - [x] generate_test_commands_json(): creates test commands artifact
  - [x] save_test_commands_json(): persists to .xaheen directory
  - [x] Includes: unit_test, lint, build, dev, e2e, smoke_test commands
- [x] Ensure commands are compatible with bash allowlist

---

## Phase 3 — Sidecar provider support (OpenRouter / LM Studio / Ollama) ✅ COMPLETE (Dec 2024)

### 1. Decide scope ✅

- [x] Sidecar only (recommended)
  - [x] summarization via sidecar_summarize()
  - [x] insight extraction via sidecar_extract_insights()
  - [x] memory/embeddings (already in Graphiti)

### 2. Implement provider interface for sidecar tasks ✅

- [x] Created `apps/backend/core/sidecar_provider.py`
- [x] Add config env vars:
  - [x] `SIDECAR_LLM_PROVIDER=openrouter|lmstudio|ollama|disabled`
  - [x] `SIDECAR_LLM_BASE_URL` for custom endpoints
  - [x] `SIDECAR_LLM_MODEL` for model selection
  - [x] `SIDECAR_LLM_API_KEY` for OpenRouter
- [x] Add base URL + model selection with sensible defaults
- [x] Add health check via check_sidecar_health()

### 3. Wire into existing tasks

- [ ] Spec pipeline compaction summarizer (optional, low priority)
- [ ] Insight extraction (can use sidecar_extract_insights)
- [ ] Optional: QA summarization

---

## Phase 4 — LSP diagnostics integration ✅ COMPLETE (Dec 2024)

- [x] Pick approach:
  - [x] Internal tool wrapper (simpler than MCP-based LSP server)
- [x] Implement diagnostics retrieval tool
  - [x] Created `apps/backend/core/lsp_diagnostics.py`
  - [x] TypeScript: tsc --noEmit, eslint
  - [x] Python: ruff, pyright
  - [x] get_diagnostics() returns structured DiagnosticsResult
  - [x] format_diagnostics_for_prompt() for prompt injection
- [x] Gate by project capabilities (ts/python)
  - [x] detect_project_language() auto-detects from config files
  - [x] LSP_DIAGNOSTICS_ENABLED env var for disabling
- [x] Add to prompts: always check diagnostics before concluding a refactor
  - [x] Added Step 6.7 to coder.md for mandatory diagnostics check

---

## Non-recommended (major refactor)

### Replace Claude Agent SDK runtime

- [ ] Only do this if you explicitly want fully-local coding agents.
- [ ] Requires:
  - [ ] re-implement tool calling
  - [ ] re-implement security hooks
  - [ ] re-implement MCP orchestration

---

## Phase 5 — Research & AI Integration (Dec 2024) ✅ COMPLETE

### 1. Perplexity Research Integration ✅ COMPLETE

- [x] Add Perplexity API service for web search
- [x] Implement deep research with streaming responses
- [x] Support multiple search focus areas (web, academic, news, youtube, reddit, writing)
- [x] Add Research view to Electron app sidebar
- [x] Display citations and sources with clickable links
- [x] Support multiple research depths (quick, standard, deep)

### 2. Knowledge Base AI Features ✅ COMPLETE

- [x] AI-powered document conversion (any format → PRD/SRSD/etc.)
- [x] Vector embeddings generation (Ollama/OpenAI)
- [x] Semantic search across indexed documents
- [x] Document chunking for efficient retrieval
- [x] Processing progress with real-time feedback

### 3. Knowledge Base Canvas Redesign ✅ COMPLETE (Dec 2024)

- [x] Canvas-like layout with AI collaboration
  - [x] LEFT: AI Chat panel for brainstorming and generation
  - [x] RIGHT: Document tabs (PRD, SRSD, Data, UI/UX, ADRs, Tasks)
- [x] Enhanced AI output with fancy markdown rendering
- [x] "Apply to Document" action from AI suggestions
- [x] Quick generate buttons for common doc types
- [x] File count badges on category tabs

---

## Phase 6 — Data Management & Neon MCP (Dec 2024) ✅ COMPLETE

### 1. Neon MCP Integration ✅ COMPLETE

- [x] Configure Neon API key in `.env`
- [x] Document supported tools in `docs/recommendations/mcp-lsp-testing.md`
  - [x] Project/Branch management
  - [x] SQL execution
  - [x] Schema comparison
  - [x] Migration support
  - [x] Query optimization

### 2. Data Management Screen ✅ COMPLETE

- [x] Create `apps/frontend/src/renderer/components/data-management/`
- [x] Add 4 tabs:
  - [x] Query: SQL editor with execution and history
  - [x] Schema: Table browser with column details
  - [x] Seed: Mock data templates (Users, E-commerce, Blog, SaaS)
  - [x] AI: Natural language → SQL query generation
- [x] Add to sidebar navigation (shortcut: M)
- [x] Connection status indicator

---

## Definition of done (global)

- [x] Scoreboard exists and is used for QA signoff
  - [x] acceptance_scoreboard.json schema defined
  - [x] Planner creates scoreboard (Phase 3.7)
  - [x] QA reviewer loads and updates scoreboard
- [x] Smoke test runs reliably and prevents broken baseline progression
  - [x] run_smoke_test_harness() at session start
  - [x] Results saved to .xaheen/smoke_test_result.json
- [x] Playwright MCP works for web projects (QA agents)
- [x] Sidecar provider can run summaries/insights with safe fallback
  - [x] sidecar_provider.py with OpenRouter/Ollama/LM Studio
  - [x] sidecar_summarize() and sidecar_extract_insights()
- [x] Session summaries allow diagnosing stuck patterns
- [x] Project knowledge base is versioned and referenced by specs
  - [x] kb_context.py loads KB for spec writer
  - [x] Planner Phase 0.5 for KB context
- [x] ERD canvas JSON and exports are stable and reviewable in PRs
- [x] Research capabilities integrated with Perplexity AI
- [x] Knowledge Base supports AI conversion and semantic search
- [x] Data Management screen with Neon MCP integration
- [x] Knowledge Base canvas-like UI with AI collaboration
