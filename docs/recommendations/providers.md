# Providers: Claude SDK, OpenRouter, LM Studio, local models

## Current constraints

- The main coding harness uses **Claude Agent SDK** via `core/client.py:create_client()`.
- This gives you:
  - sandboxing
  - file permission scoping
  - tool permissions and MCP servers
  - hooks (bash allowlist)

Because of this, swapping the *primary coding agent runtime* to a non-SDK model is not a drop-in change.

## What you already have

### Graphiti memory providers
The Graphiti subsystem already supports multiple providers and includes:

- OpenRouter provider (`integrations/graphiti/providers_pkg/llm_providers/openrouter_llm.py`)
- Ollama provider (and likely embedder support)

This means OpenRouter/local inference is already viable for **memory and embeddings**.

## Recommended approach: sidecar providers first

### Why
- Lowest risk: you keep SDK security and tool behavior.
- Highest leverage: summarization, insight extraction, embeddings can be moved off the primary model.

### Sidecar tasks to move first

- **Phase output summarization** (spec pipeline compaction)
- **Insight extraction** (`insight_extractor`)
- **Memory embeddings / reranking** (Graphiti already)

## LM Studio

LM Studio typically exposes an **OpenAI-compatible HTTP endpoint**.

Recommendation:

- Add an OpenAI-compatible provider for sidecar tasks with configurable:
  - `LMSTUDIO_BASE_URL`
  - `LMSTUDIO_API_KEY` (often not required)
  - `LMSTUDIO_MODEL`

Then you can treat LM Studio similarly to your OpenRouter approach (OpenAI-compatible base URL).

## OpenRouter

OpenRouter is already present for Graphiti.

Recommendation:

- Extend OpenRouter support to sidecar tasks:
  - Use it for summarization / insight extraction when configured.

## Ollama

Ollama is already present (model detector + Graphiti providers).

Recommendation:

- Allow Ollama for embeddings and summarization in offline mode.

## If you truly want a local coding runtime (bigger change)

You would need to introduce an abstraction like:

- `AgentRuntime` interface
  - `ClaudeSdkRuntime` (current)
  - `OpenAiCompatibleRuntime` (OpenRouter / LM Studio / vLLM)
  - `LocalRuntime` (Ollama)

And re-implement:

- tool calling protocol
- hooks/security enforcement
- streaming + message types

This is feasible but should be treated as a “Phase 3 / fork” effort.
