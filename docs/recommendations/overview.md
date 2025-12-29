# Recommendations overview

## Goals

- **Reliability:** reduce “half-implemented” and “prematurely done” states.
- **Velocity:** shorten time-to-first-correct-change per session.
- **Safety:** preserve your existing sandbox + allowlist + worktree isolation guarantees.
- **Cost control:** enable cheaper models for side tasks without destabilizing the main harness.

## High-impact improvements

## 1) Acceptance scoreboard (JSON) as definition of done

Create a durable per-spec JSON file that lists requirements as pass/fail checks.

- Benefits:
  - prevents premature completion
  - creates a stable orientation artifact across context windows
  - enables deterministic QA signoff

## 2) Initializer step (environment scaffolding)

Add a first-class initializer that produces:

- a “how to run” script
- a “smoke test” script
- a progress log

## 3) Enforced session prologue

Make every coding session start by:

- reading progress + scoreboard
- checking git log and current branch
- running smoke test if relevant

This can be enforced by the orchestrator by pre-gathering these outputs and putting them into the prompt context.

## 4) Observability upgrades

Persist a small `session_summary.json` for each session:

- model + thinking budget
- tool counts
- elapsed time
- status + reason
- blocked commands

Then you can do trend analysis:

- what causes stuck subtasks
- what tool patterns correlate with success

## 5) Safer “sidecar models”

Keep Claude Agent SDK as the main runtime (for now), but allow:

- OpenRouter / LM Studio / Ollama to run:
  - summarization
  - insight extraction
  - memory embedding

This delivers cost control and offline capability without replacing the core harness.

## 6) Better E2E tooling

Add Playwright MCP alongside Puppeteer/Electron MCP.

- Playwright tends to be more robust for modern SPAs and can improve QA consistency.

## 7) LSP / diagnostics tooling

Add tooling to retrieve:

- TypeScript diagnostics
- Python/Ruff diagnostics
- ESLint results

and surface them into the prompt context automatically.

## Out of scope (unless you decide otherwise)

- Replacing the Claude Agent SDK runtime entirely with a local model runtime.
  - This is possible, but it is a larger architectural fork.
