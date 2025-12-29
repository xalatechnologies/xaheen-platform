# Comparison: Anthropic “Effective harnesses for long-running agents”

Source: https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents

## Executive summary

Your harness already matches several key recommendations:

- The **work is decomposed** into manageable chunks using `implementation_plan.json` subtasks.
- You have **session-to-session continuity** via:
  - git history (worktree branch per spec)
  - persistent task logs
  - recovery/attempt tracking
  - Graphiti memory (optional) + file fallback
- You explicitly support **tooling for E2E testing** (Electron MCP / Puppeteer MCP) and a distinct QA loop.

The biggest missing piece relative to the article is a **durable, test-like “feature scoreboard”** that starts failing and can only be flipped to passing with evidence.

## Article takeaways (condensed)

The article identifies recurring failure modes in long-running coding agents:

- Agents try to **one-shot** large builds, run out of context, and leave partially-implemented states.
- Agents can **prematurely declare completion** after seeing some progress.
- Agents can mark things done without **end-to-end verification**.

The proposed harness structure:

- **Initializer agent** creates:
  - `init.sh` (or equivalent) for starting services / doing basic verification
  - a progress log (e.g. `claude-progress.txt`)
  - an initial git commit
- **Feature list / tests file** (often JSON):
  - comprehensive list of requirements
  - starts failing (`passes=false`)
  - subsequent agents only flip `passes` to `true`
- **Incremental progress**:
  - work one feature at a time
  - always end in a clean mergeable state
- **Getting up to speed ritual**:
  - `pwd`, read progress, read feature list, read git log
  - run basic smoke/E2E before starting new work

## Current state: where you align

### Incremental progress
- You already guide the model to focus on a single unit of work:
  - `agents/coder.py` selects one subtask (`get_next_subtask`) and generates a minimal prompt.

### Clean-state and reliability
- `post_session_processing()` enforces bookkeeping in Python (good), including:
  - attempt tracking + stuck detection
  - recording good commits
  - memory saving

### Testing support
- You have a QA loop and conditional E2E automation tooling.

## Current gaps (relative to the article)

### 1) Durable “feature scoreboard” (tests-as-contract)
- `implementation_plan.json` is a *plan*, not a *definition of done*.
- A plan can be completed even if end-to-end behavior is still broken.

### 2) Initializer environment scaffolding as a first-class artifact
- You have a first-run planner session, but no explicit initializer artifact like:
  - a deterministic `init.sh`/`smoke_test.sh`
  - a single canonical progress file meant for fresh-context onboarding

### 3) Enforced “getting bearings” ritual
- Some of this may be in prompts, but it isn’t a first-class, enforced harness step.

## Recommendations

### A) Add an “acceptance scoreboard” JSON per spec
- File: `.xaheen/specs/<spec>/acceptance_scoreboard.json`
- Rules:
  - Entries only added by initializer/spec pipeline.
  - Coding/QA agents may only flip `passes: false -> true`.
  - No deletions or edits to steps.

### B) Add initializer artifacts
- Add generated scripts:
  - `scripts/dev_start.sh` (or project-specific command list)
  - `scripts/smoke_test.sh` (runs quick E2E checks when possible)
- Add a canonical progress file:
  - `claude-progress.txt`

### C) Make smoke/E2E checks part of the harness
- Before a coding session begins, run a quick smoke test.
- If it fails, the next session’s highest priority is to restore baseline functionality.

## Completion criteria for this doc

If you implement the above, your harness will align extremely well with the practices in the article while preserving your current strengths (worktrees, security hooks, deterministic post-processing, and QA tooling).
