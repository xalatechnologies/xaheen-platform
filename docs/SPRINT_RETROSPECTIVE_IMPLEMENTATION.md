# Sprint Retrospective & AI Learning System - Implementation Guide

**Version:** 1.0.0
**Created:** December 2024
**Status:** In Progress

---

## Executive Summary

This document provides a comprehensive implementation guide for the **Sprint Retrospective & AI Learning System** - a three-part enhancement to XAHEEN that transforms AI agents into learning team members.

### Goals

1. **Pre-Build Clarification** - AI asks clarifying questions before implementation
2. **Post-Build Retrospectives** - AI-generated sprint retrospectives with learnings
3. **Real-Time Ideation Monitoring** - Continuous codebase improvement tracking
4. **Supabase Integration** - All insights persisted as project memory for future tasks

### Why This Matters

- **Agents learn from past tasks** - Retrospectives feed into agent context
- **Continuous improvement** - Ideations track security, performance, standards
- **Knowledge accumulation** - Supabase stores insights for cross-task learning
- **Human-AI alignment** - Clarification questions ensure shared understanding

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        SPRINT RETROSPECTIVE SYSTEM                           │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  Task Starts                                                                 │
│       │                                                                      │
│       ▼                                                                      │
│  ┌─────────────────┐                                                        │
│  │ 1. CLARIFICATION│◄── Mandatory questions before coding                   │
│  │    PHASE        │                                                        │
│  └────────┬────────┘                                                        │
│           │ User answers                                                     │
│           ▼                                                                  │
│  ┌─────────────────┐                                                        │
│  │ 2. PLANNING &   │◄── Agent checks Ideation for relevant items            │
│  │    CODING       │                                                        │
│  └────────┬────────┘                                                        │
│           │                                                                  │
│           ▼                                                                  │
│  ┌─────────────────┐                                                        │
│  │ 3. QA LOOP      │◄── Self-validating quality assurance                   │
│  └────────┬────────┘                                                        │
│           │ QA Approved                                                      │
│           ▼                                                                  │
│  ┌─────────────────┐       ┌─────────────────┐                              │
│  │ 4. RETROSPECTIVE│──────►│ 5. SUPABASE     │                              │
│  │    GENERATION   │       │    KNOWLEDGE    │                              │
│  └────────┬────────┘       │    BASE         │                              │
│           │                └────────┬────────┘                              │
│           ▼                         │                                        │
│  ┌─────────────────┐               │                                        │
│  │ 6. IDEATION     │◄──────────────┘                                        │
│  │    UPDATES      │                                                        │
│  └─────────────────┘                                                        │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Data Flow

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                           KNOWLEDGE ACCUMULATION FLOW                         │
├──────────────────────────────────────────────────────────────────────────────┤
│                                                                               │
│  Local Artifacts                   Supabase (Cloud Knowledge)                 │
│  ────────────────                 ──────────────────────────                  │
│                                                                               │
│  ┌─────────────────┐              ┌─────────────────┐                        │
│  │ spec.md         │──────sync───►│ kb_documents    │                        │
│  │ implementation  │              │ (retrospective) │                        │
│  │ _plan.json      │              └────────┬────────┘                        │
│  │ qa_report.md    │                       │                                 │
│  │ QA_FIX_REQ.md   │                       ▼                                 │
│  └────────┬────────┘              ┌─────────────────┐                        │
│           │                       │ kb_chunks       │◄── Vector embeddings   │
│           │                       │ (searchable)    │    for semantic search │
│           ▼                       └────────┬────────┘                        │
│  ┌─────────────────┐                       │                                 │
│  │ TASK_RETRO      │──────sync───►         │                                 │
│  │ SPECTIVE.md     │                       │                                 │
│  └─────────────────┘                       ▼                                 │
│                               ┌─────────────────────────┐                    │
│                               │ Future Agent Context    │                    │
│                               │ ─────────────────────── │                    │
│                               │ • Past decisions        │                    │
│                               │ • Patterns discovered   │                    │
│                               │ • Issues encountered    │                    │
│                               │ • Standards followed    │                    │
│                               │ • Improvements needed   │                    │
│                               └─────────────────────────┘                    │
│                                                                               │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## Phase 1: Retrospective System

### 1.1 Backend Module Structure

**Location:** `apps/backend/retrospective/`

```
apps/backend/retrospective/
├── __init__.py              # Module exports
├── generator.py             # Main retrospective generation orchestrator
├── collector.py             # Collects data from spec artifacts
├── formatter.py             # Formats retrospective as markdown
├── supabase_sync.py         # Syncs to Supabase knowledge base
├── schemas.py               # Pydantic data models
└── sections/                # Section-specific generators
    ├── __init__.py
    ├── summary.py           # What was done
    ├── decisions.py         # Design/infrastructure decisions
    ├── standards.py         # Standards followed/broken
    ├── acceptance.py        # AC status with evidence
    ├── issues.py            # Constraints and issues encountered
    ├── improvements.py      # What could be better
    └── insights.py          # Industry-standard recommendations
```

### 1.2 Supabase Schema Additions

**New Tables:**

```sql
-- ============================================
-- Task Retrospectives
-- ============================================

CREATE TABLE IF NOT EXISTS task_retrospectives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  task_id TEXT NOT NULL,                    -- Spec directory name (e.g., "001-add-auth")
  task_name TEXT NOT NULL,
  
  -- Summary data
  duration_minutes INTEGER,
  qa_iterations INTEGER,
  files_modified INTEGER,
  lines_added INTEGER,
  lines_removed INTEGER,
  
  -- Full retrospective content
  content TEXT NOT NULL,                    -- Full markdown content
  
  -- Structured sections (JSONB for flexibility)
  sections JSONB DEFAULT '{}',              -- Parsed sections as JSON
  
  -- Key extracts for quick access
  decisions JSONB DEFAULT '[]',             -- Array of key decisions
  issues_encountered JSONB DEFAULT '[]',    -- Array of issues
  improvements JSONB DEFAULT '[]',          -- Array of improvement suggestions
  acceptance_criteria JSONB DEFAULT '[]',   -- AC status array
  
  -- Metadata
  model_used TEXT,
  generated_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_retrospectives_project ON task_retrospectives(project_id);
CREATE INDEX idx_retrospectives_task ON task_retrospectives(task_id);

-- ============================================
-- Task Insights (Extracted learnings)
-- ============================================

CREATE TABLE IF NOT EXISTS task_insights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  retrospective_id UUID REFERENCES task_retrospectives(id) ON DELETE CASCADE,
  task_id TEXT NOT NULL,
  
  -- Insight categorization
  type TEXT NOT NULL,                       -- decision, pattern, issue, improvement, security, performance
  category TEXT NOT NULL,                   -- architecture, security, performance, ux, standards, infrastructure
  severity TEXT DEFAULT 'info',             -- critical, high, medium, low, info
  
  -- Insight content
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  rationale TEXT,                           -- Why this decision/pattern was used
  affected_files TEXT[],                    -- Files involved
  code_references JSONB DEFAULT '[]',       -- Line references, snippets
  
  -- For agent memory
  embedding vector(1536),                   -- For semantic search
  tags TEXT[],
  
  -- Tracking
  status TEXT DEFAULT 'active',             -- active, resolved, deprecated
  resolved_in_task TEXT,                    -- Task ID that resolved this
  resolved_at TIMESTAMPTZ,
  
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_insights_project ON task_insights(project_id);
CREATE INDEX idx_insights_type ON task_insights(type);
CREATE INDEX idx_insights_category ON task_insights(category);
CREATE INDEX idx_insights_embedding ON task_insights 
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- ============================================
-- Ideation Items (Enhanced)
-- ============================================

CREATE TABLE IF NOT EXISTS ideation_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  
  -- Source tracking
  source_type TEXT NOT NULL,                -- manual, task_discovery, context7, security_scan, dependency_watch
  source_task_id TEXT,                      -- Task that discovered this (if task_discovery)
  source_data JSONB DEFAULT '{}',           -- Source-specific metadata
  
  -- Ideation content
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,                   -- security, performance, ux, dependencies, architecture, standards
  severity TEXT DEFAULT 'medium',           -- critical, high, medium, low
  
  -- Affected areas
  affected_files TEXT[],
  affected_components TEXT[],
  
  -- Recommendations
  recommendation TEXT,
  estimated_effort TEXT,                    -- small, medium, large
  priority_score FLOAT DEFAULT 0.5,         -- 0-1 score
  
  -- Status tracking
  status TEXT DEFAULT 'draft',              -- draft, selected, in_progress, fixed, dismissed
  fixed_by JSONB,                           -- {task_id, commit, notes, fixed_at}
  
  -- For agent memory
  embedding vector(1536),
  tags TEXT[],
  
  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_ideation_project ON ideation_items(project_id);
CREATE INDEX idx_ideation_category ON ideation_items(category);
CREATE INDEX idx_ideation_status ON ideation_items(status);
CREATE INDEX idx_ideation_source ON ideation_items(source_type);
CREATE INDEX idx_ideation_embedding ON ideation_items 
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- ============================================
-- Semantic Search Functions
-- ============================================

CREATE OR REPLACE FUNCTION search_task_insights(
  query_embedding vector(1536),
  match_project_id UUID,
  match_types TEXT[] DEFAULT NULL,
  match_categories TEXT[] DEFAULT NULL,
  match_threshold FLOAT DEFAULT 0.7,
  match_count INT DEFAULT 10
)
RETURNS TABLE (
  id UUID,
  task_id TEXT,
  type TEXT,
  category TEXT,
  title TEXT,
  description TEXT,
  rationale TEXT,
  similarity FLOAT
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    ti.id,
    ti.task_id,
    ti.type,
    ti.category,
    ti.title,
    ti.description,
    ti.rationale,
    1 - (ti.embedding <=> query_embedding) as similarity
  FROM task_insights ti
  WHERE ti.project_id = match_project_id
    AND ti.status = 'active'
    AND (match_types IS NULL OR ti.type = ANY(match_types))
    AND (match_categories IS NULL OR ti.category = ANY(match_categories))
    AND 1 - (ti.embedding <=> query_embedding) > match_threshold
  ORDER BY ti.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

CREATE OR REPLACE FUNCTION search_ideation_items(
  query_embedding vector(1536),
  match_project_id UUID,
  match_categories TEXT[] DEFAULT NULL,
  include_fixed BOOLEAN DEFAULT FALSE,
  match_threshold FLOAT DEFAULT 0.7,
  match_count INT DEFAULT 10
)
RETURNS TABLE (
  id UUID,
  source_type TEXT,
  title TEXT,
  description TEXT,
  category TEXT,
  severity TEXT,
  status TEXT,
  recommendation TEXT,
  similarity FLOAT
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    ii.id,
    ii.source_type,
    ii.title,
    ii.description,
    ii.category,
    ii.severity,
    ii.status,
    ii.recommendation,
    1 - (ii.embedding <=> query_embedding) as similarity
  FROM ideation_items ii
  WHERE ii.project_id = match_project_id
    AND (include_fixed OR ii.status NOT IN ('fixed', 'dismissed'))
    AND (match_categories IS NULL OR ii.category = ANY(match_categories))
    AND 1 - (ii.embedding <=> query_embedding) > match_threshold
  ORDER BY ii.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;
```

### 1.3 Data Models (schemas.py)

```python
from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from typing import Optional
from pydantic import BaseModel

class DecisionType(str, Enum):
    DESIGN = "design"
    INFRASTRUCTURE = "infrastructure"
    ARCHITECTURE = "architecture"
    SECURITY = "security"
    PERFORMANCE = "performance"
    UX = "ux"

class ACStatus(str, Enum):
    PASS = "pass"
    FAIL = "fail"
    PARTIAL = "partial"
    NOT_TESTED = "not_tested"

class InsightCategory(str, Enum):
    SECURITY = "security"
    PERFORMANCE = "performance"
    ARCHITECTURE = "architecture"
    STANDARDS = "standards"
    INFRASTRUCTURE = "infrastructure"
    UX = "ux"
    DEPENDENCIES = "dependencies"

@dataclass
class Decision:
    type: DecisionType
    title: str
    description: str
    rationale: str
    alternatives_considered: list[str] = field(default_factory=list)
    affected_files: list[str] = field(default_factory=list)

@dataclass
class AcceptanceCriterion:
    criterion: str
    status: ACStatus
    evidence: str
    notes: Optional[str] = None

@dataclass
class Issue:
    title: str
    description: str
    resolution: Optional[str] = None
    severity: str = "medium"
    category: str = "general"

@dataclass
class Improvement:
    title: str
    description: str
    category: InsightCategory
    priority: str = "medium"
    estimated_effort: str = "medium"

@dataclass
class CodebaseInsight:
    category: InsightCategory
    title: str
    description: str
    recommendation: str
    industry_standard: Optional[str] = None
    affected_files: list[str] = field(default_factory=list)

@dataclass
class Retrospective:
    task_id: str
    task_name: str
    generated_at: datetime
    
    # Metrics
    duration_minutes: int
    qa_iterations: int
    files_modified: int
    lines_added: int
    lines_removed: int
    
    # Content sections
    summary: str                           # What was done
    decisions: list[Decision]              # All key decisions
    standards_followed: list[str]          # Which standards were adhered to
    rules_broken: list[dict]               # Rules broken with explanations
    constraints: list[str]                 # Limitations encountered
    issues: list[Issue]                    # Problems and resolutions
    improvements: list[Improvement]        # What could be better
    acceptance_criteria: list[AcceptanceCriterion]
    vulnerabilities_fixed: list[str]
    next_steps: list[str]
    codebase_insights: list[CodebaseInsight]
    
    # Full markdown
    markdown_content: str
```

### 1.4 Collector Implementation (collector.py)

The collector gathers data from existing spec artifacts:

```python
"""
Data Collector for Retrospective Generation
============================================

Collects structured data from spec directory artifacts:
- spec.md - Original specification
- implementation_plan.json - Subtask breakdown
- qa_report.md - QA validation results
- QA_FIX_REQUEST.md - Issues fixed
- context.json - Codebase context used
- acceptance_scoreboard.json - AC tracking
"""

from pathlib import Path
from dataclasses import dataclass
from typing import Optional
import json

@dataclass
class CollectedData:
    """All data needed for retrospective generation."""
    # Spec content
    spec_content: str
    spec_metadata: dict
    
    # Implementation details
    implementation_plan: dict
    subtasks_completed: list[dict]
    subtasks_total: int
    
    # QA data
    qa_reports: list[str]  # All QA report versions
    qa_iterations: int
    qa_signoff: Optional[dict]
    
    # Acceptance criteria
    acceptance_scoreboard: dict
    
    # Context
    codebase_context: dict
    
    # Git data (from worktree)
    files_changed: list[str]
    commits: list[dict]
    diff_summary: dict  # lines added/removed

def collect_spec_data(spec_dir: Path, project_dir: Path) -> CollectedData:
    """
    Collect all data from spec directory for retrospective generation.
    
    Args:
        spec_dir: Path to spec directory (.xaheen/specs/XXX-name/)
        project_dir: Path to project root
        
    Returns:
        CollectedData with all relevant artifacts
    """
    # Implementation will read files and structure the data
    ...
```

### 1.5 Retrospective Prompt

**Location:** `apps/backend/prompts/retrospective.md`

```markdown
# Task Retrospective Generation

You are generating a comprehensive retrospective for a completed development task.
Think of this as a sprint retrospective meeting where you, as the AI developer,
share insights with your human teammates.

## Available Data

### Specification
{spec_content}

### Implementation Plan
{implementation_plan}

### Completed Subtasks
{subtasks}

### QA Reports
{qa_reports}

### Acceptance Criteria Status
{acceptance_scoreboard}

### Codebase Context
{codebase_context}

### Git Changes
Files modified: {files_changed}
Commits: {commits}
Lines: +{lines_added} -{lines_removed}

## Generate Retrospective

Create a detailed retrospective covering:

### 1. What Was Done
Summarize the implementation work completed:
- Main features/components created
- Key files modified
- Technologies/patterns used

### 2. Design Decisions
Document significant design choices:
- What approach was chosen and why
- Alternatives considered
- Trade-offs made

### 3. Infrastructure Decisions
Document infrastructure/tooling choices:
- Libraries/dependencies added
- Configuration changes
- DevOps considerations

### 4. Critical Decisions
Highlight decisions with lasting codebase impact:
- Why this path was chosen
- What it enables for the future
- What constraints it introduces

### 5. Standards Followed
Which codebase standards/patterns were adhered to:
- Naming conventions
- Code organization
- Testing patterns
- Documentation standards

### 6. Rules Broken (If Any)
If any standards had to be violated:
- What rule was broken
- Why it was necessary
- Suggested remediation

### 7. Constraints Encountered
Technical limitations or blockers:
- Dependency constraints
- API limitations
- Performance constraints

### 8. Issues Encountered
Problems faced during implementation:
- What happened
- How it was resolved (or not)
- Learnings

### 9. What Could Be Better
Retrospective on the process:
- What would you do differently
- Process improvements
- Technical debt introduced

### 10. Acceptance Criteria Status
For each criterion, provide:
| Criterion | Status | Evidence |
Status: ✅ PASS | ⚠️ PARTIAL | ❌ FAIL
Include specific evidence/test results

### 11. Vulnerabilities Fixed
Security issues identified and addressed during this task

### 12. Future Suggestions
Recommendations for follow-up work:
- Technical debt to address
- Enhancements to consider
- Refactoring opportunities

### 13. Next Steps
Concrete follow-up tasks:
- What needs to happen next
- Dependencies on other work
- Prioritization suggestions

### 14. Codebase Improvement Insights
Based on industry standards and best practices, suggest improvements:

#### Security
Industry-standard security improvements...

#### Performance
Performance optimization opportunities...

#### Architecture
Architectural improvements...

#### Dependencies
Dependency updates or replacements...

## Output Format

Provide the retrospective as markdown with clear sections.
Also provide a JSON summary for structured storage:

```json
{
  "decisions": [...],
  "issues": [...],
  "improvements": [...],
  "acceptance_criteria": [...],
  "codebase_insights": [...]
}
```
```

### 1.6 Integration with QA Loop

**File:** `apps/backend/qa/loop.py`

Add retrospective trigger after QA approval:

```python
# At the end of run_qa_validation_loop, after approval

if approved:
    # Generate retrospective
    from retrospective.generator import generate_retrospective
    
    debug("qa_loop", "QA approved - generating task retrospective")
    
    retrospective = await generate_retrospective(
        spec_dir=spec_dir,
        project_dir=project_dir,
        model=model
    )
    
    # Save locally
    retro_path = spec_dir / "TASK_RETROSPECTIVE.md"
    retro_path.write_text(retrospective.markdown_content)
    
    # Sync to Supabase (if configured)
    from retrospective.supabase_sync import sync_retrospective
    await sync_retrospective(project_dir, retrospective)
    
    debug_success("qa_loop", "Retrospective generated and synced")
```

---

## Phase 2: Agent Ideation Tools

### 2.1 New Tools for Agents

**File:** `apps/backend/agents/tools_pkg/ideation_tools.py`

```python
"""
Ideation Tools for Agents
=========================

Tools that allow agents to:
1. Query ideation for relevant items before/during tasks
2. Mark ideation items as fixed
3. Add new ideation items based on discoveries
"""

from anthropic_tools import tool
from pathlib import Path

@tool
def query_ideation(
    categories: list[str] = None,
    severity: str = None,
    affected_files: list[str] = None,
    status: list[str] = None
) -> list[dict]:
    """
    Query ideation for relevant improvement items.
    
    Use this at the START of a task to check if there are security,
    performance, or UX improvements that should be addressed.
    
    Args:
        categories: Filter by category (security, performance, ux, dependencies, architecture)
        severity: Minimum severity (critical, high, medium, low)
        affected_files: Files being touched - matches against ideation affected_files
        status: Status filter (draft, selected) - defaults to non-fixed items
        
    Returns:
        List of relevant ideation items with id, title, description, recommendation
    """
    ...

@tool
def mark_ideation_fixed(
    ideation_id: str,
    notes: str,
    commit_ref: str = None
) -> dict:
    """
    Mark an ideation item as fixed during the current task.
    
    Call this AFTER you've addressed an ideation item during implementation.
    
    Args:
        ideation_id: The ID of the ideation item that was fixed
        notes: Description of what was done to fix it
        commit_ref: Optional commit reference where the fix was made
        
    Returns:
        Updated ideation item status
    """
    ...

@tool
def add_ideation_item(
    title: str,
    description: str,
    category: str,
    severity: str = "medium",
    affected_files: list[str] = None,
    recommendation: str = None
) -> dict:
    """
    Add a new ideation item discovered during task implementation.
    
    Use this when you discover:
    - Security vulnerabilities that need attention
    - Performance issues that could be improved
    - Code patterns that don't follow best practices
    - Dependency updates that would be beneficial
    
    Args:
        title: Brief title for the improvement
        description: Detailed description of the issue/opportunity
        category: Category (security, performance, ux, dependencies, architecture, standards)
        severity: Severity level (critical, high, medium, low)
        affected_files: Files related to this ideation
        recommendation: Suggested fix or approach
        
    Returns:
        Created ideation item
    """
    ...
```

### 2.2 Agent Prompt Updates

Add to `apps/backend/prompts/coder.md`:

```markdown
## Pre-Task Ideation Check

Before starting implementation, ALWAYS:
1. Use `query_ideation` to check for relevant improvements
2. If ideation items match your task scope, incorporate fixes
3. After fixing an ideation item, call `mark_ideation_fixed`

## Discovery During Implementation

As you implement, if you discover:
- Security vulnerabilities → call `add_ideation_item` with category="security"
- Performance issues → call `add_ideation_item` with category="performance"
- Standard violations → call `add_ideation_item` with category="standards"
- Outdated dependencies → call `add_ideation_item` with category="dependencies"

This builds the project's improvement knowledge base.
```

---

## Phase 3: Real-Time Ideation Monitoring

### 3.1 Backend Monitor Service

**Location:** `apps/backend/ideation/monitor/`

```
apps/backend/ideation/monitor/
├── __init__.py
├── engine.py               # Main monitoring loop
├── watchers/
│   ├── __init__.py
│   ├── context7.py         # Context7 MCP for tech stack updates
│   ├── security.py         # Security vulnerability scanning
│   ├── dependencies.py     # Package version monitoring
│   └── standards.py        # Codebase standards checking
├── reporters/
│   ├── __init__.py
│   └── realtime.py         # Real-time IPC event emission
└── agent_bridge.py         # Agent ↔ Ideation communication
```

### 3.2 Frontend Real-Time Integration

**New IPC Channels:**

```typescript
// apps/frontend/src/shared/constants/ipc.ts
export const IDEATION_CHANNELS = {
  MONITOR_START: 'ideation:monitorStart',
  MONITOR_STOP: 'ideation:monitorStop',
  ITEM_ADDED: 'ideation:itemAdded',
  ITEM_UPDATED: 'ideation:itemUpdated',
  ITEM_FIXED: 'ideation:itemFixed',
  SYNC_SUPABASE: 'ideation:syncSupabase',
} as const;
```

### 3.3 Enhanced Ideation Store

```typescript
// Additions to apps/frontend/src/renderer/stores/ideation-store.ts

interface IdeationState {
  // Existing fields...
  
  // Real-time monitoring
  isMonitoring: boolean;
  lastScanTime: Date | null;
  
  // Agent integration tracking
  itemsFixedByAgents: Map<string, FixedByAgentInfo>;
  
  // Source breakdown
  sourceBreakdown: {
    context7: number;
    securityScan: number;
    dependencyWatch: number;
    taskDiscovery: number;
    manual: number;
  };
}

interface FixedByAgentInfo {
  taskId: string;
  taskName: string;
  fixedAt: Date;
  commitHash?: string;
  notes: string;
}
```

---

## Phase 4: Clarification Questions

### 4.1 Clarification Phase

**File:** `apps/backend/spec/phases/clarification_phases.py`

Inject clarification checkpoint after spec writing:

```python
class ClarificationPhaseMixin:
    """Mixin for clarification question generation."""
    
    async def generate_clarification_questions(
        self,
        spec_content: str,
        context: dict
    ) -> list[dict]:
        """
        Generate clarifying questions based on spec analysis.
        
        Returns questions covering:
        - Scope ambiguities
        - Technical choices
        - UX preferences
        - Integration details
        - Priority decisions
        """
        ...
```

### 4.2 Frontend Component

**File:** `apps/frontend/src/renderer/components/task-detail/task-review/ClarificationQuestionsMessage.tsx`

```typescript
interface ClarificationQuestion {
  id: string;
  category: 'scope' | 'technical' | 'ux' | 'integration' | 'priority';
  question: string;
  context: string;
  options?: string[];
  answer?: string;
}

const ClarificationQuestionsMessage: React.FC<{
  questions: ClarificationQuestion[];
  onSubmit: (answers: Record<string, string>) => void;
}> = ({ questions, onSubmit }) => {
  // Render questions with answer inputs
  // All questions must be answered (mandatory)
};
```

---

## Phase 5: Integration & Knowledge Base

### 5.1 Agent Context Loading

Modify `apps/frontend/src/main/supabase/agent-context-service.ts`:

```typescript
interface AgentContext {
  // Existing fields...
  
  // New: Past task insights
  pastInsights: Array<{
    taskId: string;
    type: string;
    title: string;
    description: string;
    relevance: number;
  }>;
  
  // New: Relevant ideation items
  ideationItems: Array<{
    id: string;
    title: string;
    category: string;
    severity: string;
    recommendation: string;
  }>;
}

async buildContextForTask(taskContext: TaskContext): Promise<AgentContext> {
  // Existing logic...
  
  // Add: Query past task insights
  const insights = await this.queryTaskInsights(
    taskContext.description,
    taskContext.filePaths
  );
  
  // Add: Query relevant ideation items
  const ideation = await this.queryRelevantIdeation(
    taskContext.domain,
    taskContext.filePaths
  );
  
  return {
    ...existingContext,
    pastInsights: insights,
    ideationItems: ideation,
  };
}
```

### 5.2 Supabase Sync Service

**File:** `apps/frontend/src/main/supabase/retrospective-sync-service.ts`

```typescript
/**
 * Retrospective Sync Service
 * 
 * Syncs task retrospectives to Supabase:
 * - Creates kb_documents entry
 * - Generates embeddings for chunks
 * - Extracts and stores task_insights
 * - Updates ideation from discoveries
 */

export class RetrospectiveSyncService {
  async syncRetrospective(
    projectId: string,
    retrospective: Retrospective
  ): Promise<void> {
    // 1. Create kb_document for retrospective
    await this.createRetrospectiveDocument(projectId, retrospective);
    
    // 2. Extract and store insights
    await this.extractAndStoreInsights(projectId, retrospective);
    
    // 3. Create ideation items from improvements
    await this.createIdeationFromImprovements(projectId, retrospective);
    
    // 4. Generate embeddings for semantic search
    await this.generateEmbeddings(projectId, retrospective);
  }
}
```

---

## Implementation Checklist

### Phase 1: Retrospective System

#### Backend Module Structure
- [ ] Create `apps/backend/retrospective/__init__.py`
- [ ] Create `apps/backend/retrospective/schemas.py` - Data models
- [ ] Create `apps/backend/retrospective/collector.py` - Artifact collection
- [ ] Create `apps/backend/retrospective/generator.py` - AI generation
- [ ] Create `apps/backend/retrospective/formatter.py` - Markdown formatting
- [ ] Create `apps/backend/retrospective/supabase_sync.py` - Cloud sync
- [ ] Create `apps/backend/retrospective/sections/` - Section generators

#### Supabase Schema
- [ ] Create migration file for `task_retrospectives` table
- [ ] Create migration file for `task_insights` table
- [ ] Create migration file for `ideation_items` table (enhanced)
- [ ] Add `search_task_insights` function
- [ ] Add `search_ideation_items` function
- [ ] Test migrations on local Supabase

#### Prompts
- [ ] Create `apps/backend/prompts/retrospective.md`
- [ ] Create `apps/backend/prompts/codebase_insights.md`
- [ ] Test prompt with sample data

#### QA Integration
- [ ] Modify `apps/backend/qa/loop.py` - Add retrospective trigger
- [ ] Add async generation after QA approval
- [ ] Handle errors gracefully (non-blocking)

#### Frontend IPC
- [ ] Add IPC channels to `apps/frontend/src/shared/constants/ipc.ts`
- [ ] Create `apps/frontend/src/main/ipc-handlers/task/retrospective-handlers.ts`
- [ ] Add `getRetrospective` handler
- [ ] Add `regenerateRetrospective` handler

#### Supabase Sync (Frontend)
- [ ] Create `apps/frontend/src/main/supabase/retrospective-sync-service.ts`
- [ ] Implement `syncRetrospective` method
- [ ] Add embedding generation
- [ ] Connect to agent-context-service

#### UI Component
- [ ] Create `apps/frontend/src/renderer/components/task-detail/TaskRetrospective.tsx`
- [ ] Add collapsible sections for each part
- [ ] Add AC status table with colored badges
- [ ] Add "Regenerate" button
- [ ] Add to `TaskDetailPanel.tsx` as new tab

### Phase 2: Agent Ideation Tools

#### Backend Tools
- [ ] Create `apps/backend/agents/tools_pkg/ideation_tools.py`
- [ ] Implement `query_ideation` tool
- [ ] Implement `mark_ideation_fixed` tool
- [ ] Implement `add_ideation_item` tool
- [ ] Register tools in registry

#### Agent Integration
- [ ] Update `apps/backend/prompts/coder.md` - Add ideation instructions
- [ ] Update `apps/backend/prompts/qa_fixer.md` - Add ideation instructions
- [ ] Add pre-task ideation check to agent startup
- [ ] Connect agent → ideation reporting pipeline

### Phase 3: Real-Time Monitoring

#### Backend Monitor
- [ ] Create `apps/backend/ideation/monitor/__init__.py`
- [ ] Create `apps/backend/ideation/monitor/engine.py` - Main loop
- [ ] Create `apps/backend/ideation/monitor/watchers/context7.py`
- [ ] Create `apps/backend/ideation/monitor/watchers/security.py`
- [ ] Create `apps/backend/ideation/monitor/watchers/dependencies.py`
- [ ] Create `apps/backend/ideation/monitor/reporters/realtime.py`

#### Frontend Real-Time
- [ ] Add IPC channels for monitoring events
- [ ] Update ideation-store with monitoring state
- [ ] Add real-time update handlers
- [ ] Update UI with monitoring indicators

### Phase 4: Clarification Questions

#### Backend Phase
- [ ] Create `apps/backend/spec/phases/clarification_phases.py`
- [ ] Create `apps/backend/prompts/clarification_questions.md`
- [ ] Modify `apps/backend/spec/pipeline/orchestrator.py` - Add phase

#### Frontend
- [ ] Add IPC channels for clarification
- [ ] Create `ClarificationQuestionsMessage.tsx` component
- [ ] Modify `agent-events-handlers.ts` - Detect checkpoint
- [ ] Update `TaskReview.tsx` - Add clarification condition
- [ ] Add resume mechanism after answers

### Phase 5: Integration & Polish

#### Knowledge Base Integration
- [ ] Update `agent-context-service.ts` - Load past insights
- [ ] Connect retrospectives → agent context pipeline
- [ ] Test semantic search with retrospective data

#### Ideation UI Enhancements
- [ ] Add "Task Insights" dedicated section
- [ ] Add source filtering (Context7, Security, Tasks)
- [ ] Add "Fixed by Agent" badges and links
- [ ] Add monitoring status indicator

#### Testing
- [ ] End-to-end test: Task → Retrospective → Supabase
- [ ] End-to-end test: Agent queries ideation
- [ ] End-to-end test: Agent marks item fixed
- [ ] End-to-end test: Clarification → Resume

#### Documentation
- [ ] Update CLAUDE.md with new features
- [ ] Add configuration options documentation
- [ ] Create user guide for retrospectives

---

## Configuration

### Backend (.env)

```bash
# Feature Flags (all ON by default per requirements)
ENABLE_CLARIFICATION_PHASE=true
ENABLE_RETROSPECTIVE_GENERATION=true
ENABLE_TASK_IDEATION_GENERATION=true
ENABLE_REALTIME_MONITORING=true

# Retrospective Settings
RETROSPECTIVE_MODEL=claude-sonnet-4-5-20250929
RETROSPECTIVE_MAX_TOKENS=8000
```

### Frontend

Settings exposed in UI for:
- Retrospective auto-generation toggle (defaults to true)
- Ideation monitoring interval
- Supabase sync preferences

---

## Success Criteria

1. **Retrospective Generation**
   - Every QA-approved task gets a TASK_RETROSPECTIVE.md
   - Retrospective synced to Supabase kb_documents
   - Insights extracted and searchable

2. **Agent Learning**
   - Agents query past insights before starting tasks
   - Agents check ideation for relevant improvements
   - Agents report back fixes with task/commit links

3. **Knowledge Accumulation**
   - Insights grow project knowledge base over time
   - Semantic search returns relevant past learnings
   - Ideation reflects discoveries from all tasks

4. **Clarification Alignment**
   - AI asks relevant questions before implementation
   - Questions are mandatory (cannot skip)
   - Answers incorporated into spec context

---

*Implementation Guide created for Sprint Retrospective & AI Learning System*
