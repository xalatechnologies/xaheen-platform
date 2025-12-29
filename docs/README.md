# Docs

This folder contains internal design notes, analysis, and implementation recommendations for improving the XAHEEN / Xaheen harness.

## Contents

- `harness/anthropic-effective-harnesses.md`
  - Comparison against Anthropic's "Effective harnesses for long-running agents" article.
- `recommendations/overview.md`
  - High-level improvements (reliability, velocity, UX, safety).
- `recommendations/providers.md`
  - Providers roadmap (Claude SDK constraints, OpenRouter, LM Studio, local models, Ollama).
- `recommendations/mcp-lsp-testing.md`
  - MCP servers (Playwright/Electron/Puppeteer/Neon), LSP/diagnostics, testing frameworks.
- `roadmap/implementation-plan.md`
  - Step-by-step plan with checklists and phased rollout.

## Implementation Status (Dec 2024)

| Phase | Feature | Status |
|-------|---------|--------|
| 0 | Knowledge Base (versioned) | Complete |
| 0 | ERD Canvas Editor | Complete |
| 1 | Acceptance Scoreboard | Complete |
| 1 | Progress Log Generator | Complete |
| 1 | Session Summary Metadata | Complete |
| 2 | Playwright MCP Integration | Complete |
| 2 | Smoke Test Scripts | Complete |
| 2 | Test Command Discovery | Complete |
| 5 | Perplexity Research | Complete |
| 5 | KB AI Features | Complete |
| 5 | KB Canvas Redesign | Complete |
| 6 | Neon MCP Integration | Complete |
| 6 | Data Management Screen | Complete |
| 3 | Sidecar Provider Support | Pending |
| 4 | LSP Diagnostics | Pending |

## Project knowledge base

- `knowledge_base/README.md`
  - Versioned source of truth for PRD/SRSD/ERD/UI-UX and ADRs.
- `knowledge_base/data/erd.canvas.json`
  - ERD Canvas source-of-truth (when the ERD editor is implemented).
- `knowledge_base/data/schema.prisma`
  - Generated Prisma schema export.
- `knowledge_base/data/erd.mmd`
  - Generated Mermaid export.

## Non-goals

- This documentation does not change runtime behavior by itself.
- It avoids vendor-specific commitments unless explicitly decided.
