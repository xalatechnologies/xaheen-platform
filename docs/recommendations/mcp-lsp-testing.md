# MCP, LSP, and testing improvements

## MCP servers

### 0) Neon MCP (database interaction) ✅ CONFIGURED

Package: `@neondatabase/mcp-server-neon`
GitHub: https://github.com/neondatabase/mcp-server-neon

**Supported Tools:**
- **Project Management**: `list_projects`, `create_project`, `delete_project`
- **Branch Management**: `create_branch`, `delete_branch`, `compare_database_schema`
- **SQL Execution**: `run_sql`, `run_sql_transaction`, `get_database_tables`, `describe_table_schema`
- **Migrations**: `prepare_database_migration`, `complete_database_migration`
- **Query Optimization**: `list_slow_queries`, `explain_sql_statement`, `prepare_query_tuning`

**Setup:**
1. Get Neon API key from https://neon.tech/docs/manage/api-keys
2. Add to `.env`: `NEON_API_KEY=your-api-key`

**Use Cases:**
- Generate ERD from actual database schema
- Run migrations safely with branch-based testing
- Optimize slow queries
- Sync KB data model with production schema

### 1) Playwright MCP (recommended)

Current state:
- QA agents can get Electron MCP tools for Electron projects.
- QA agents can get Puppeteer MCP tools for web frontends.

Add:
- A Playwright MCP server option for web frontends.

Why:
- better selector engine
- improved cross-browser coverage
- often more stable E2E automation

Integration points:
- `apps/backend/core/client.py`:
  - add `PLAYWRIGHT_TOOLS`
  - add `mcp_servers["playwright"]` config
  - gate by capability + env var

### 2) MCP tool gating and security

Maintain these invariants:
- only QA agents receive browser automation tools
- tools are injected based on `project_index.json` capabilities
- env var flags must be explicit (opt-in)

## Testing frameworks and automation

### 1) Test command discovery as a harness artifact

Generate a per-project file:
- `.xaheen/test_commands.json`

Include:
- unit test command
- lint command
- formatting command
- e2e command
- dev server command

Benefit:
- reduces token spend each session
- reduces random/unsafe command exploration

### 2) Baseline smoke test

Implement a minimal test that runs before feature work:

- For web apps:
  - start dev server
  - run E2E flow (Playwright/Puppeteer)

- For backend apps:
  - run unit tests or a quick health check

If smoke fails:
- the session should prioritize restoring baseline.

## LSP integration

### 1) What to add

A safe diagnostics tool that can return:
- TypeScript diagnostics (tsserver)
- ESLint diagnostics
- Python diagnostics (ruff/mypy)

### 2) Why

- reduces hallucination risk
- makes refactors safer
- accelerates bug fixing

### 3) Safety considerations

- restrict workspace root to `project_dir`
- no network access
- avoid exposing arbitrary file reads outside the allowlisted directory

## Suggested order of implementation

1. Playwright MCP (QA only)
2. Test command discovery + smoke test script generation
3. LSP diagnostics integration
