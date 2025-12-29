# Agentic Configuration Guide

This guide explains how to configure agentic design patterns in XAHEEN on a per-spec basis.

## Overview

XAHEEN supports several agentic patterns that can be configured individually for each spec:

| Pattern | Description | Default |
|---------|-------------|---------|
| **Events** | Event-driven architecture for real-time updates | Enabled |
| **Reflection** | Self-validation loops and self-critique | Enabled |
| **Orchestration** | Dynamic agent routing and consensus | Enabled |
| **Governance** | Human oversight checkpoints | Enabled |
| **Audit** | Decision logging and trails | Enabled |

## Configuration Methods

### 1. Environment Variables (Global Defaults)

Set global defaults via environment variables in `apps/backend/.env`:

```bash
# Events
AGENTIC_EVENTS_ENABLED=true
AGENTIC_EVENT_TRANSPORT=supabase  # local, supabase, both

# Reflection
AGENTIC_REFLECTION_ENABLED=true
AGENTIC_SELF_CRITIQUE_MODE=high_risk_only  # disabled, high_risk_only, always
AGENTIC_MAX_REVISION_ATTEMPTS=3

# Orchestration
AGENTIC_ORCHESTRATION_ENABLED=true
AGENTIC_DYNAMIC_ROUTING=true
AGENTIC_COST_OPTIMIZATION=true
AGENTIC_CONSENSUS_ENABLED=false

# Governance
AGENTIC_GOVERNANCE_ENABLED=true
AGENTIC_CHECKPOINT_MODE=auto  # disabled, manual, auto, strict

# Audit
AGENTIC_AUDIT_ENABLED=true
AGENTIC_AUDIT_LEVEL=detailed  # minimal, standard, detailed, verbose
```

### 2. Per-Spec Configuration (task_metadata.json)

Override defaults for specific specs by adding an `agentic` section to `task_metadata.json`:

```json
{
  "task": "Implement user authentication",
  "complexity": "standard",
  "agentic": {
    "reflection": {
      "enabled": true,
      "self_critique_mode": "high_risk_only"
    },
    "orchestration": {
      "dynamic_routing": true,
      "cost_optimization": true
    },
    "governance": {
      "checkpoint_mode": "auto"
    }
  }
}
```

### 3. Programmatic Configuration

```python
from agents.agentic_config import AgenticConfig, get_config_for_spec

# Load from task_metadata.json with validation
config = get_config_for_spec(spec_dir, validate=True)

# Create from dictionary
config = AgenticConfig.from_dict({
    "reflection": {"enabled": True},
    "governance": {"checkpoint_mode": "strict"}
})

# Use preset configurations
config = AgenticConfig.minimal()  # Events + basic audit only
config = AgenticConfig.full()     # All patterns enabled
config = AgenticConfig.disabled() # All patterns disabled
```

## Configuration Patterns

### Events Configuration

Controls the event bus system for real-time updates to the UI.

```json
{
  "agentic": {
    "events": {
      "enabled": true,
      "transport": "supabase",
      "emit_subtask_events": true,
      "emit_session_events": true,
      "emit_tool_events": false
    }
  }
}
```

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `enabled` | boolean | `true` | Enable/disable event bus |
| `transport` | string | `"supabase"` | `local`, `supabase`, or `both` |
| `emit_subtask_events` | boolean | `true` | Emit events for subtask lifecycle |
| `emit_session_events` | boolean | `true` | Emit events for agent sessions |
| `emit_tool_events` | boolean | `false` | Emit events for tool calls (noisy) |

### Reflection Configuration

Controls self-validation loops and self-critique.

```json
{
  "agentic": {
    "reflection": {
      "enabled": true,
      "pre_implementation_enabled": true,
      "mid_execution_enabled": true,
      "post_execution_enabled": true,
      "self_critique_mode": "high_risk_only",
      "max_revision_attempts": 3,
      "confidence_threshold": 0.7
    }
  }
}
```

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `enabled` | boolean | `true` | Enable/disable reflection |
| `self_critique_mode` | string | `"high_risk_only"` | `disabled`, `high_risk_only`, `always` |
| `max_revision_attempts` | integer | `3` | Max revisions before giving up |
| `confidence_threshold` | number | `0.7` | Min confidence to proceed |

### Orchestration Configuration

Controls agent routing and multi-agent consensus.

```json
{
  "agentic": {
    "orchestration": {
      "enabled": true,
      "dynamic_routing": true,
      "cost_optimization": true,
      "consensus_enabled": false,
      "consensus_threshold": 0.7,
      "consensus_agent_count": 3
    }
  }
}
```

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `enabled` | boolean | `true` | Enable/disable orchestration |
| `dynamic_routing` | boolean | `true` | Route tasks based on complexity |
| `cost_optimization` | boolean | `true` | Use cheaper models for simple tasks |
| `consensus_enabled` | boolean | `false` | Enable multi-agent consensus |
| `consensus_threshold` | number | `0.7` | Required agreement ratio |
| `consensus_agent_count` | integer | `3` | Number of agents for consensus |

### Governance Configuration

Controls human oversight and approval checkpoints.

```json
{
  "agentic": {
    "governance": {
      "enabled": true,
      "checkpoint_mode": "auto",
      "checkpoint_timeout_minutes": 60,
      "require_approval_for_high_risk": true,
      "require_approval_for_deletions": true,
      "require_approval_for_credentials": true,
      "max_files_without_approval": 10
    }
  }
}
```

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `enabled` | boolean | `true` | Enable/disable governance |
| `checkpoint_mode` | string | `"auto"` | `disabled`, `manual`, `auto`, `strict` |
| `checkpoint_timeout_minutes` | integer | `60` | Timeout waiting for approval |
| `require_approval_for_*` | boolean | `true` | Require approval for specific actions |
| `max_files_without_approval` | integer | `10` | File limit before approval needed |

### Audit Configuration

Controls decision logging and audit trails.

```json
{
  "agentic": {
    "audit": {
      "enabled": true,
      "level": "detailed",
      "log_routing_decisions": true,
      "log_tool_usage": true,
      "log_reflection_results": true,
      "supabase_sync_enabled": true
    }
  }
}
```

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `enabled` | boolean | `true` | Enable/disable audit |
| `level` | string | `"detailed"` | `minimal`, `standard`, `detailed`, `verbose` |
| `log_*` | boolean | `true` | Log specific decision types |
| `supabase_sync_enabled` | boolean | `true` | Sync to Supabase |

## Example Configurations

### Simple Bug Fix (Minimal)

For quick, low-risk fixes with minimal overhead:

```json
{
  "task": "Fix button styling",
  "complexity": "simple",
  "agentic": {
    "events": {"enabled": true, "transport": "local"},
    "reflection": {"enabled": false},
    "orchestration": {"enabled": false},
    "governance": {"enabled": false},
    "audit": {"enabled": true, "level": "minimal"}
  }
}
```

### Standard Feature (Balanced)

For typical features with balanced oversight:

```json
{
  "task": "Add user profile page",
  "complexity": "standard",
  "agentic": {
    "reflection": {
      "enabled": true,
      "self_critique_mode": "high_risk_only"
    },
    "orchestration": {
      "dynamic_routing": true,
      "cost_optimization": true
    },
    "governance": {
      "checkpoint_mode": "auto"
    },
    "audit": {"level": "detailed"}
  }
}
```

### Critical Migration (Strict)

For high-risk changes requiring maximum oversight:

```json
{
  "task": "Migrate database schema",
  "complexity": "complex",
  "agentic": {
    "reflection": {
      "enabled": true,
      "self_critique_mode": "always",
      "max_revision_attempts": 5,
      "confidence_threshold": 0.9
    },
    "orchestration": {
      "consensus_enabled": true,
      "consensus_threshold": 0.8
    },
    "governance": {
      "checkpoint_mode": "strict",
      "require_approval_for_deletions": true,
      "max_files_without_approval": 3
    },
    "audit": {"level": "verbose"}
  }
}
```

## Schema Validation

The configuration is validated against a JSON Schema:

```
apps/backend/schemas/agentic_config_schema.json
```

### Validating Configuration

```python
from agents.agentic_config import validate_agentic_config

config = {"reflection": {"self_critique_mode": "invalid"}}
errors = validate_agentic_config(config)
if errors:
    print("Validation errors:", errors)
```

### Strict Mode

To fail on validation errors:

```python
# Raises ValueError on validation errors
config = AgenticConfig.from_task_metadata(spec_dir, strict=True)
```

## Best Practices

1. **Start with defaults** - Only override what you need
2. **Match complexity** - Use stricter settings for riskier tasks
3. **Enable audit** - Always keep audit enabled for traceability
4. **Use auto governance** - Let the system decide when to checkpoint
5. **Test configurations** - Validate your config before running

## Migration from Legacy

If using older agentic configuration:

```python
# Old (separate env vars per pattern)
EVENTS_ENABLED=true
REFLECTION_ENABLED=true

# New (unified configuration)
# Same env vars work, but now support per-spec override via task_metadata.json
```

## Troubleshooting

### Schema Not Found

```
WARNING - Agentic config schema not found
```

Ensure the schema file exists at:
```
apps/backend/schemas/agentic_config_schema.json
```

### Validation Errors

```
WARNING - Agentic config validation errors: ...
```

Check your configuration against the schema. Common issues:
- Invalid enum values (e.g., `"checkpoint_mode": "invalid"`)
- Wrong types (e.g., `"enabled": "yes"` instead of `true`)
- Values out of range (e.g., `"consensus_threshold": 1.5`)

### jsonschema Not Available

```
DEBUG - jsonschema not available, skipping validation
```

Install jsonschema (should be available via mcp dependency):
```bash
pip install jsonschema
```
