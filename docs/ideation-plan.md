 Summary of the 3-Feature System:

  | Feature                    | Description                                                                  |
  |----------------------------|------------------------------------------------------------------------------|
  | 1. Pre-Build Clarification | Mandatory questions phase before implementation                              |
  | 2. Sprint Retrospective    | Always-generated comprehensive summary with decisions, learnings, AC status  |
  | 3. Real-Time Ideation      | Continuous monitoring via Context7/MCP, agent integration, auto-fix tracking |

  Key Behaviors (Confirmed):
  - Clarification questions are mandatory (no skip)
  - Retrospectives are always generated on task completion
  - Ideation shows both mixed view with badges AND dedicated Task Insights section
  - Agents query ideation before tasks and report back fixes
                                                                                                      
⏺ User approved Claude's plan
  ⎿  Plan saved to: ~/.claude/plans/whimsical-dancing-seal.md · /plan to edit
     Enhanced Human-AI Collaboration & Sprint Retrospective System

     Overview

     This plan implements three interconnected features to enhance human-AI collaboration during the 
     build process:

     1. Pre-Build Clarification Questions - AI asks clarifying questions before finalizing specs
     2. Post-Build Sprint Retrospective - Comprehensive AI-generated retrospective with learnings
     3. Ideation Integration - Auto-generate improvement ideations based on task discoveries

     Goal: Create a continuous improvement loop where the AI acts as a sprint team member, providing 
     insights for infrastructure, security, performance, and codebase improvements.

     ---
     Feature 1: Pre-Build Clarification Questions

     Purpose

     AI asks clarifying questions during the planning phase to ensure alignment before coding begins.

     Architecture

     Task Creation → Spec Writing → [CLARIFICATION CHECKPOINT] → Planning → Coding
                                           ↓
                                   Questions generated
                                           ↓
                                   UI displays questions
                                           ↓
                                   User provides answers
                                           ↓
                                   Spec updated with context
                                           ↓
                                   Resume planning phase

     Backend Changes

     New Files

     | File                                             | Purpose                    |
     |--------------------------------------------------|----------------------------|
     | apps/backend/spec/phases/clarification_phases.py | Clarification phase mixin  |
     | apps/backend/prompts/clarification_questions.md  | Question generation prompt |

     Modified Files

     | File                                       | Change                              |
     |--------------------------------------------|-------------------------------------|
     | apps/backend/spec/pipeline/orchestrator.py | Add clarification phase to sequence |
     | apps/backend/spec/phases/executor.py       | Include ClarificationPhaseMixin     |

     Data Structure: clarifications.json

     {
       "status": "pending|answered",
       "questions": [
         {
           "id": "q1",
           "category": "scope|technical|ux|integration|priority",
           "question": "Should the feature support both OAuth and API key auth?",
           "context": "Affects architecture complexity",
           "options": ["OAuth only", "API key only", "Both"],
           "answer": null
         }
       ],
       "created_at": "ISO timestamp",
       "answered_at": null
     }

     Frontend Changes

     New Files

     | File                                                                              | Purpose     
          |
     |-----------------------------------------------------------------------------------|-------------
     -----|
     | src/renderer/components/task-detail/task-review/ClarificationQuestionsMessage.tsx | Q&A UI 
     component |
     | src/main/ipc-handlers/task/clarification-handlers.ts                              | IPC handlers
          |

     Modified Files

     | File                                               | Change                                     
           |
     |----------------------------------------------------|--------------------------------------------
     ------|
     | src/shared/constants/ipc.ts                        | Add TASK_CLARIFICATION_* channels          
           |
     | src/shared/types/task.ts                           | Add clarification_pending status, question 
     types |
     | src/renderer/components/task-detail/TaskReview.tsx | Add clarification condition                
           |
     | src/main/ipc-handlers/agent-events-handlers.ts     | Detect clarification checkpoint            
           |

     New IPC Channels

     TASK_CLARIFICATION_PENDING: 'task:clarificationPending'
     TASK_CLARIFICATION_SUBMIT: 'task:clarificationSubmit'
     TASK_CLARIFICATION_GET: 'task:clarificationGet'
     TASK_CLARIFICATION_SKIP: 'task:clarificationSkip'

     ---
     Feature 2: Post-Build Sprint Retrospective

     Purpose

     Generate comprehensive retrospective when task completes, covering decisions, issues, standards, 
     and recommendations - like an AI sprint team member.

     Retrospective Sections

     | Section                    | Content                                                         |
     |----------------------------|-----------------------------------------------------------------|
     | What Was Done              | Tasks performed, files modified, components created             |
     | Design Decisions           | Architecture choices with rationale                             |
     | Infrastructure Decisions   | Tooling, deployment, configuration choices                      |
     | Critical Decisions         | Key decisions affecting codebase with "why"                     |
     | Standards Followed         | Which codebase rules/patterns were adhered to                   |
     | Rules Broken & Why         | If any standards violated, explanation                          |
     | Constraints Encountered    | Technical limitations, blockers, dependencies                   |
     | Issues Encountered         | Problems faced during implementation                            |
     | What Could Be Better       | Retrospective learnings, process improvements                   |
     | Acceptance Criteria Status | Each AC with pass/fail and evidence                             |
     | Vulnerabilities Fixed      | Security issues found and addressed                             |
     | Future Suggestions         | Enhancement recommendations                                     |
     | Next Steps                 | Follow-up tasks, AI recommendations                             |
     | Codebase Insights          | Infrastructure/package improvements based on industry standards |

     Backend Changes

     New Directory Structure

     apps/backend/retrospective/
     ├── __init__.py
     ├── generator.py      # Main generation logic
     ├── collector.py      # Data collection from spec artifacts
     ├── formatter.py      # Markdown formatting
     ├── sections/         # Section-specific generators
     │   ├── decisions.py
     │   ├── standards.py
     │   ├── acceptance.py
     │   └── insights.py
     └── schemas.py        # Data structures

     New Files

     | File                                      | Purpose                            |
     |-------------------------------------------|------------------------------------|
     | apps/backend/retrospective/generator.py   | Main retrospective generation      |
     | apps/backend/prompts/retrospective.md     | AI prompt for analysis             |
     | apps/backend/prompts/codebase_insights.md | Industry standards analysis prompt |

     Modified Files

     | File                    | Change                               |
     |-------------------------|--------------------------------------|
     | apps/backend/qa/loop.py | Trigger retrospective on QA approval |

     Output: TASK_RETROSPECTIVE.md

     # Task Retrospective

     **Task**: 001-add-user-authentication
     **Generated**: 2024-01-15T14:30:00Z
     **Duration**: 2h 45m
     **QA Iterations**: 2

     ## 1. What Was Done
     - Created `auth/` module with JWT token handling
     - Added login/logout endpoints to API
     - Implemented password hashing with bcrypt
     ...

     ## 8. Acceptance Criteria Status

     | Criterion | Status | Evidence |
     |-----------|--------|----------|
     | User can log in with email/password | ✅ PASS | Tested via POST /api/auth/login |
     | Failed login returns 401 | ✅ PASS | Verified with invalid credentials |
     | Session expires after 24h | ⚠️ PARTIAL | Implemented but not fully tested |

     ## 11. Codebase Improvement Insights

     Based on industry standards and best practices:

     ### Security
     - Consider adding rate limiting to auth endpoints (OWASP recommendation)
     - Token refresh mechanism would improve security posture

     ### Performance
     - Database queries in auth could benefit from connection pooling

     ### Architecture
     - Current auth pattern could be extracted to shared middleware
     ...

     Frontend Changes

     New Files

     | File                                                      | Purpose               |
     |-----------------------------------------------------------|-----------------------|
     | src/renderer/components/task-detail/TaskRetrospective.tsx | Retrospective display |
     | src/main/ipc-handlers/task/retrospective-handlers.ts      | IPC handlers          |

     Modified Files

     | File                                                    | Change                            |
     |---------------------------------------------------------|-----------------------------------|
     | src/shared/constants/ipc.ts                             | Add TASK_*_RETROSPECTIVE channels |
     | src/renderer/components/task-detail/TaskDetailPanel.tsx | Add Retrospective tab             |

     New IPC Channels

     TASK_GET_RETROSPECTIVE: 'task:getRetrospective'
     TASK_REGENERATE_RETROSPECTIVE: 'task:regenerateRetrospective'

     ---
     Feature 3: Real-Time Ideation Monitoring System

     Purpose

     Transform Ideation into a real-time monitoring dashboard that:
     1. Continuously monitors the codebase for vulnerabilities, security issues, and improvements
     2. Connects to Context7/MCP to fetch updates on technologies in the tech stack
     3. Auto-updates without manual refresh - real-time WebSocket/IPC updates
     4. Guides agents - Agents check ideation before/during tasks and fix issues opportunistically
     5. Reports back - Agents mark items as fixed and document what was done

     Architecture

     ┌─────────────────────────────────────────────────────────────────────────┐
     │                    REAL-TIME IDEATION MONITORING                         │
     ├─────────────────────────────────────────────────────────────────────────┤
     │                                                                          │
     │  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐              │
     │  │  Context7    │    │  Security    │    │  Dependency  │              │
     │  │  MCP Server  │    │  Scanners    │    │  Watchers    │              │
     │  └──────┬───────┘    └──────┬───────┘    └──────┬───────┘              │
     │         │                   │                   │                       │
     │         └───────────────────┼───────────────────┘                       │
     │                             ▼                                           │
     │                    ┌─────────────────┐                                  │
     │                    │ Ideation Engine │                                  │
     │                    │   (Background)  │                                  │
     │                    └────────┬────────┘                                  │
     │                             │                                           │
     │         ┌───────────────────┼───────────────────┐                       │
     │         ▼                   ▼                   ▼                       │
     │  ┌─────────────┐    ┌─────────────┐    ┌─────────────┐                 │
     │  │ Security    │    │ Performance │    │ Tech Stack  │                 │
     │  │ Findings    │    │ Findings    │    │ Updates     │                 │
     │  └─────────────┘    └─────────────┘    └─────────────┘                 │
     │                             │                                           │
     │                             ▼                                           │
     │                    ┌─────────────────┐                                  │
     │                    │  Ideation Tab   │◄──── Real-time updates           │
     │                    │   (Frontend)    │      No refresh needed           │
     │                    └─────────────────┘                                  │
     │                                                                          │
     └─────────────────────────────────────────────────────────────────────────┘

     ┌─────────────────────────────────────────────────────────────────────────┐
     │                    AGENT ↔ IDEATION INTEGRATION                          │
     ├─────────────────────────────────────────────────────────────────────────┤
     │                                                                          │
     │  Task Starts                                                             │
     │       │                                                                  │
     │       ▼                                                                  │
     │  ┌─────────────────────────────────────────┐                            │
     │  │ 1. Agent checks Ideation for relevant   │                            │
     │  │    items (security, deps, UX for scope) │                            │
     │  └────────────────────┬────────────────────┘                            │
     │                       ▼                                                  │
     │  ┌─────────────────────────────────────────┐                            │
     │  │ 2. Agent incorporates ideation items    │                            │
     │  │    into task planning if applicable     │                            │
     │  └────────────────────┬────────────────────┘                            │
     │                       ▼                                                  │
     │  ┌─────────────────────────────────────────┐                            │
     │  │ 3. During implementation, agent fixes   │                            │
     │  │    ideation items opportunistically     │                            │
     │  └────────────────────┬────────────────────┘                            │
     │                       ▼                                                  │
     │  ┌─────────────────────────────────────────┐                            │
     │  │ 4. Agent reports back to Ideation:      │                            │
     │  │    - Mark items as "fixed"              │                            │
     │  │    - Document what was done             │                            │
     │  │    - Link to task/commit                │                            │
     │  └─────────────────────────────────────────┘                            │
     │                                                                          │
     └─────────────────────────────────────────────────────────────────────────┘

     Example Flow: Tailwind CSS 4 Update

     1. Context7 detects: "Tailwind CSS 4.0 released with new features"
            ↓
     2. Ideation Engine creates entry:
        - Type: "tech_stack_update"
        - Title: "Upgrade to Tailwind CSS 4.0"
        - Category: "UX Improvement"
        - Affected: ["tailwind.config.js", "package.json"]
            ↓
     3. UI updates in real-time (no refresh)
            ↓
     4. User creates task: "Build new dashboard component"
            ↓
     5. Agent pre-task check:
        - Queries ideation for relevant items
        - Finds: "Tailwind CSS 4.0 upgrade"
        - Determines: Applicable to current UI task
            ↓
     6. Agent implementation:
        - Builds dashboard component
        - Also upgrades Tailwind to 4.0
        - Uses new Tailwind 4 features where appropriate
            ↓
     7. Agent reports back:
        - Ideation item marked: "fixed_in_task"
        - Links to: task-id, commit hash
        - Notes: "Upgraded during dashboard build"
            ↓
     8. Retrospective includes:
        - "Fixed ideation item: Tailwind 4.0 upgrade"

     Backend Changes

     New Background Service: apps/backend/ideation/monitor/

     apps/backend/ideation/monitor/
     ├── __init__.py
     ├── engine.py           # Main monitoring loop
     ├── watchers/
     │   ├── context7.py     # Context7 MCP integration
     │   ├── security.py     # Security vulnerability scanning
     │   ├── dependencies.py # Package version monitoring
     │   └── standards.py    # Codebase standards checking
     ├── reporters/
     │   └── realtime.py     # Real-time event emission
     └── agent_bridge.py     # Agent ↔ Ideation communication

     Agent Integration: Add to apps/backend/agents/

     # In coder.py or session.py - before task execution
     async def pre_task_ideation_check(spec_dir: Path, project_dir: Path) -> list[IdeationItem]:
         """Check ideation for items relevant to current task scope."""
         ideation = load_ideation(project_dir)
         task_context = load_spec(spec_dir)

         # Find relevant ideation items
         relevant = filter_by_relevance(
             ideation.items,
             task_files=task_context.affected_files,
             task_domain=task_context.domain,
             status=['draft', 'selected']  # Not already fixed
         )

         return relevant

     # After fixing an ideation item during task
     async def report_ideation_fix(
         project_dir: Path,
         ideation_id: str,
         task_id: str,
         commit_hash: str,
         notes: str
     ) -> None:
         """Mark ideation item as fixed and link to task."""
         update_ideation_status(
             project_dir,
             ideation_id,
             status='fixed_in_task',
             fixed_by={
                 'task_id': task_id,
                 'commit': commit_hash,
                 'fixed_at': datetime.now().isoformat(),
                 'notes': notes
             }
         )

     New Agent Tool: Ideation Query

     @tool
     def query_ideation(
         categories: list[str] = None,
         severity: str = None,
         affected_files: list[str] = None
     ) -> list[dict]:
         """Query ideation for relevant improvement items.

         Use this to check if there are security, performance, or UX improvements
         that should be addressed while working on the current task.

         Args:
             categories: Filter by category (security, performance, ux, dependencies)
             severity: Minimum severity (critical, high, medium, low)
             affected_files: Files that would be touched - matches against ideation affected_files

         Returns:
             List of relevant ideation items with id, title, description, and recommendation
         """

     @tool
     def mark_ideation_fixed(
         ideation_id: str,
         notes: str,
         commit_ref: str = None
     ) -> dict:
         """Mark an ideation item as fixed during the current task.

         Call this after you've addressed an ideation item during implementation.

         Args:
             ideation_id: The ID of the ideation item that was fixed
             notes: Description of what was done to fix it
             commit_ref: Optional commit reference where the fix was made

         Returns:
             Updated ideation item status
         """

     Frontend Changes

     Real-Time Updates: WebSocket/IPC Streaming

     // New IPC channels for real-time updates
     IDEATION_MONITOR_START: 'ideation:monitorStart'      // Start background monitoring
     IDEATION_MONITOR_STOP: 'ideation:monitorStop'        // Stop monitoring
     IDEATION_ITEM_ADDED: 'ideation:itemAdded'            // New item detected
     IDEATION_ITEM_UPDATED: 'ideation:itemUpdated'        // Item status changed
     IDEATION_ITEM_FIXED: 'ideation:itemFixed'            // Item fixed by agent

     Enhanced Ideation Store

     interface IdeationState {
       // ... existing fields ...

       // Real-time monitoring
       isMonitoring: boolean;
       lastScanTime: Date | null;
       pendingItems: number;

       // Agent integration tracking
       itemsFixedByAgents: Map<string, FixedByAgentInfo>;

       // Source tracking
       sourceBreakdown: {
         context7: number;
         securityScan: number;
         dependencyWatch: number;
         taskDiscovery: number;
         manualGeneration: number;
       };
     }

     interface FixedByAgentInfo {
       taskId: string;
       taskName: string;
       fixedAt: Date;
       commitHash?: string;
       notes: string;
     }

     UI Enhancements

     Ideation Tab (Enhanced)
     ├── [Real-time indicator: 🟢 Monitoring | 🔴 Paused]
     ├── [Last scan: 2 minutes ago]
     ├── Filters
     │   ├── Source: [All | Context7 | Security | Dependencies | Tasks]
     │   ├── Status: [Open | In Progress | Fixed | Dismissed]
     │   └── Severity: [Critical | High | Medium | Low]
     ├── Item List
     │   ├── [Badge: NEW | CONTEXT7 | SECURITY | FIXED BY AGENT]
     │   ├── Title + Description
     │   ├── Affected Files
     │   ├── Recommendation
     │   └── [If fixed: "Fixed in Task X by Agent" with link]
     └── Task Insights Section
         ├── Grouped by task
         └── Shows what agents discovered + fixed

     Data Structures

     Enhanced Ideation Item

     {
       "id": "idea-ctx7-tailwind-001",
       "type": "tech_stack_update",
       "source": {
         "type": "context7",
         "detectedAt": "2024-01-15T10:00:00Z",
         "mcpServer": "context7",
         "query": "tailwind css updates"
       },
       "title": "Upgrade to Tailwind CSS 4.0",
       "description": "Tailwind CSS 4.0 released with performance improvements...",
       "category": "ux_improvement",
       "severity": "medium",
       "affectedFiles": ["tailwind.config.js", "package.json", "src/**/*.tsx"],
       "recommendation": "Update package.json and migrate config to new format",
       "references": ["https://tailwindcss.com/blog/tailwindcss-v4"],
       "status": "draft",
       "fixedBy": null
     }

     // After agent fixes it:
     {
       "status": "fixed_in_task",
       "fixedBy": {
         "taskId": "task-dashboard-001",
         "taskName": "Build dashboard component",
         "agentType": "coder",
         "commit": "abc123",
         "fixedAt": "2024-01-15T14:30:00Z",
         "notes": "Upgraded Tailwind to 4.0 and migrated config. Used new color-mix() for gradients."
       }
     }

     ---
     Implementation Order

     Phase 1: Retrospective System (Foundation - Lower Risk)

     Estimated: 2-3 days
     1. Create apps/backend/retrospective/ module structure
     2. Implement data collector from existing artifacts
     3. Add retrospective prompt with all sections
     4. Integrate with QA loop completion
     5. Add frontend IPC handlers
     6. Create TaskRetrospective component
     7. Add to TaskDetailPanel as new tab

     Phase 2: Agent Ideation Tools (Core Integration)

     Estimated: 2 days
     1. Create query_ideation tool for agents
     2. Create mark_ideation_fixed tool for agents
     3. Add pre-task ideation check to agent startup
     4. Update agent prompts to use ideation tools
     5. Connect agent → ideation reporting pipeline

     Phase 3: Real-Time Ideation Monitoring (Major Feature)

     Estimated: 4-5 days
     1. Create apps/backend/ideation/monitor/ module
     2. Implement Context7 watcher for tech stack updates
     3. Implement security vulnerability scanner
     4. Implement dependency version watcher
     5. Create real-time IPC event emission
     6. Update frontend store for real-time updates
     7. Enhance Ideation UI with monitoring indicators
     8. Add "Fixed by Agent" tracking and display

     Phase 4: Clarification Questions (Higher Complexity)

     Estimated: 3 days
     1. Create clarification phase mixin
     2. Add clarification prompt
     3. Modify orchestrator phase sequence
     4. Add frontend IPC handlers
     5. Create ClarificationQuestionsMessage component
     6. Modify agent-events-handlers for checkpoint
     7. Update TaskReview component
     8. Add resume mechanism

     Phase 5: Integration & Polish

     Estimated: 2 days
     1. Connect retrospective insights → ideation pipeline
     2. Add Task Insights dedicated section to Ideation UI
     3. Implement filtering by source (Context7, Security, Tasks, etc.)
     4. End-to-end testing of full workflow
     5. Documentation and configuration options

     ---
     Critical Files Reference

     Backend

     | File                                       | Purpose                                      |
     |--------------------------------------------|----------------------------------------------|
     | apps/backend/spec/pipeline/orchestrator.py | Phase orchestration, clarification injection |
     | apps/backend/qa/loop.py                    | Retrospective/ideation trigger point         |
     | apps/backend/spec/phases/executor.py       | Phase execution engine                       |
     | apps/backend/ideation/                     | Ideation generation system                   |

     Frontend

     | File                                                    | Purpose                   |
     |---------------------------------------------------------|---------------------------|
     | src/main/ipc-handlers/agent-events-handlers.ts          | Checkpoint detection      |
     | src/renderer/components/task-detail/TaskReview.tsx      | Review UI container       |
     | src/renderer/components/task-detail/TaskDetailPanel.tsx | Tab container             |
     | src/renderer/stores/ideation-store.ts                   | Ideation state management |

     ---
     Configuration & Behavior

     User-Confirmed Behaviors

     | Feature                  | Behavior        | Rationale                                          
                               |
     |--------------------------|-----------------|----------------------------------------------------
     --------------------------|
     | Clarification Questions  | Mandatory       | Users must answer all questions before 
     implementation proceeds               |
     | Retrospective Generation | Always Generate | Automatic on every QA-approved task - builds 
     knowledge over time             |
     | Ideation UI              | Both Views      | Task insights in mixed view with badge AND 
     dedicated "Task Insights" section |

     Backend (.env)

     # Features are ON by default per user requirements
     ENABLE_CLARIFICATION_PHASE=true      # Can disable for CI/automation
     ENABLE_RETROSPECTIVE_GENERATION=true
     ENABLE_TASK_IDEATION_GENERATION=true

     Task Metadata

     interface SpecCreationMetadata {
       requireReviewBeforeCoding?: boolean;
       // Note: clarificationPhase is mandatory, no skip option
       generateRetrospective?: boolean;    // Defaults to true
       generateTaskIdeations?: boolean;    // Defaults to true
     }

     Ideation UI Structure

     Ideation Tab
     ├── [Filter: All | Task Insights | Generated]
     ├── Mixed View (default)
     │   ├── Regular ideations
     │   └── Task insights (with "Task Discovery" badge)
     └── Task Insights Section (dedicated view)
         ├── Grouped by task
         └── Categories: Security | Performance | Standards | Architecture

     ---
     Success Criteria

     1. Clarification: AI generates relevant questions that reduce spec ambiguity
     2. Retrospective: Comprehensive summary helps team understand what happened
     3. Ideation: Actionable improvement suggestions appear in Ideation tab
     4. Learning: Team gains insights into codebase improvements over time
     5. Standards: AI identifies and reports on standards compliance
     6. Security: Vulnerabilities are proactively identified and tracked

     ---
     Plan created for enhanced human-AI collaboration sprint retrospective system

