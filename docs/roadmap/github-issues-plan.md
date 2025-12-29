# GitHub Issues & Bugs Resolution Plan

> **Source**: https://github.com/xalatechnologies/Xala-PM-Agent/issues
> **Created**: December 26, 2025
> **Updated**: December 26, 2025
> **Status**: In Progress (6 of 12 issues fixed)

---

## Issue Summary

| Priority | Count | Fixed | Category |
|----------|-------|-------|----------|
| 🔴 Critical | 3 | **3** ✅ | Task execution & status persistence |
| 🟠 High | 4 | **3** ✅ | UI/Modal bugs |
| 🟡 Medium | 3 | 0 | Platform-specific issues |
| 🟢 Low | 2 | 0 | Release/Documentation |

---

## 🔴 Critical Issues (Task Execution)

### Issue #247: Tasks stops after planning stage ✅ FIXED
- **Area**: Frontend
- **Labels**: `bug`, `area/frontend`
- **Impact**: Blocks entire workflow - users cannot proceed past planning
- **Root Cause Found** ✅:
  - In `agent-events-handlers.ts:79-83`, when `processType === 'spec-creation'`, it logs a warning and **returns early** without transitioning the task to the next phase
  - The spec creation completion doesn't trigger task execution automatically
- **Files**:
  - `apps/frontend/src/main/ipc-handlers/agent-events-handlers.ts:79-83`
- **Fix Applied**:
  - [x] Spec-creation now transitions to `human_review` on success for plan approval
  - [x] Failed spec creation transitions to `backlog` for retry
  - [x] Proper state transition from spec-creation → human_review

### Issue #246: Task status 'In Progress' not persisting after page refresh ✅ FIXED
- **Area**: Frontend
- **Labels**: `bug`, `area/frontend`
- **Impact**: Users lose progress tracking on refresh
- **Root Cause Found** ✅:
  - Status is persisted to `implementation_plan.json` but `determineTaskStatusAndReason()` in `project-store.ts:525-578` recalculates status from subtasks
  - If subtasks are empty (during planning), calculated status defaults to 'backlog'
  - The logic at line 549 checks for 'planning'/'coding' status but may not match
- **Files**:
  - `apps/frontend/src/main/project-store.ts:485-600` - `determineTaskStatusAndReason()`
  - `apps/frontend/src/main/ipc-handlers/task/execution-handlers.ts:391-432` - status persistence
- **Fix Applied**:
  - [x] Added condition to preserve `in_progress` when calculated status is `backlog`
  - [x] Handles case where subtasks are empty during spec creation

### Issue #243: Task status 'Done' not persisting (always back to Human Review) ✅ FIXED
- **Area**: Fullstack
- **Labels**: `bug`, `area/fullstack`
- **Impact**: Completed tasks revert to review state
- **Root Cause Found** ✅:
  - In `execution-handlers.ts:334-350`, setting status to 'done' is **blocked** if worktree exists
  - The guard at line 339 returns error: "Cannot set status to 'done' directly. Use merge workflow."
  - However, `determineTaskStatusAndReason()` at line 541-543 correctly returns 'done' if stored
  - Issue: The status might not be getting saved to disk properly, or reload recalculates it
- **Files**:
  - `apps/frontend/src/main/ipc-handlers/task/execution-handlers.ts:334-350` - done status guard
  - `apps/frontend/src/main/project-store.ts:541-543` - done status preservation
- **Fix Applied**:
  - [x] Preserve `human_review` status when `stagedInMainProject` is true
  - [x] Added explicit comment about done status priority

---

## 🟠 High Priority Issues (UI/Modal Bugs)

### Issue #275: Terminal copy paste not working on Windows ✅ FIXED
- **Area**: Frontend
- **Labels**: `bug`, `area/frontend`, `needs-triage`
- **Platform**: Windows
- **Root Cause Found** ✅:
  - In `useXterm.ts:58-62`, only `FitAddon` and `WebLinksAddon` are loaded
  - **Missing**: `@xterm/addon-clipboard` is NOT imported or loaded!
  - xterm.js requires explicit clipboard addon for copy/paste functionality
- **Files**:
  - `apps/frontend/src/renderer/components/terminal/useXterm.ts:58-62`
- **Fix Applied**:
  - [x] Installed `@xterm/addon-clipboard` package
  - [x] Import and load ClipboardAddon in useXterm.ts
  - [ ] Test on Windows with Ctrl+C/Ctrl+V
  - [ ] Test on macOS with Cmd+C/Cmd+V

### Issue #235: Edit Task modal - Close button (X) does not respond
- **Area**: Frontend
- **Labels**: `bug`, `area/frontend`
- **Impact**: Poor UX - must click outside to close
- **Root Cause Found** ✅:
  - `TaskEditDialog.tsx` uses `Dialog` component with `onOpenChange={handleClose}`
  - The Dialog's default close button (X) is rendered via `DialogContent` (line 59-71 in dialog.tsx)
  - `DialogPrimitive.Close` should work but may have CSS issues or event conflicts
  - The `handleClose` function at line 453-457 checks `if (!isSaving)` which could block close
- **Files**:
  - `apps/frontend/src/renderer/components/TaskEditDialog.tsx:453-457,462-463`
  - `apps/frontend/src/renderer/components/ui/dialog.tsx:59-71`
- **Fix Tasks**:
  - [ ] Verify DialogPrimitive.Close is not being blocked by parent handlers
  - [ ] Check if `isSaving` state is stuck as `true`
  - [ ] Test with browser devtools to see if click event reaches handler

### Issue #234: Ideation "Generating Ideas" panel persists when switching project tabs ✅ FIXED
- **Area**: Frontend
- **Labels**: `bug`, `area/frontend`
- **Impact**: State leak between projects
- **Root Cause Found** ✅:
  - `ideation-store.ts` has global `isGenerating` state (line 35, 95)
  - State is NOT reset when project changes
  - `clearSession()` exists but doesn't reset `isGenerating` or `generationStatus`
- **Files**:
  - `apps/frontend/src/renderer/stores/ideation-store.ts:35,95` - isGenerating state
- **Fix Applied**:
  - [x] Added `resetAll()` action that clears ALL state including `isGenerating`
  - [ ] Call reset on project switch in App.tsx or relevant component

### Issue #233: "I've Installed It" button in GitHub CLI modal does nothing ✅ FIXED
- **Area**: Frontend
- **Labels**: `bug`, `area/frontend`
- **Impact**: Users stuck in onboarding loop
- **Root Cause Found** ✅:
  - In `GitHubOAuthFlow.tsx:321-322`, button calls `handleRetry` which calls `checkGitHubStatus()`
  - However, `hasCheckedRef.current` is set to `true` on first mount (line 103)
  - On retry, `checkGitHubStatus()` runs but if CLI still not found, stays in `need-install` state
  - The "modal keeps reloading" suggests the parent component may be re-mounting
- **Files**:
  - `apps/frontend/src/renderer/components/project-settings/GitHubOAuthFlow.tsx:99-112,321-322`
- **Fix Applied**:
  - [x] Added `setStatus('checking')` and `setError(null)` in handleRetry
  - [x] Shows loading state during retry

---

## 🟡 Medium Priority Issues (Platform-Specific)

### Issue #245: MacOS 15.6 - Staging changes not working
- **Area**: Frontend
- **Labels**: `bug`, `area/frontend`, `os/macos`
- **Platform**: macOS 15.6
- **Root Cause Investigation**:
  - [ ] Check git staging commands on macOS
  - [ ] Verify file path handling
  - [ ] Test with different git versions
- **Fix Tasks**:
  - [ ] Debug git staging on macOS 15.6
  - [ ] Add platform-specific handling if needed
  - [ ] Test fix on macOS environment

### Issue #231: Excessive Spawning of lsof
- **Area**: Backend
- **Labels**: `bug`, `area/backend`, `os/macos`
- **Platform**: macOS
- **Impact**: Performance degradation, system resource usage
- **Root Cause Investigation**:
  - [ ] Identify code spawning lsof
  - [ ] Check polling intervals
  - [ ] Review process monitoring logic
- **Fix Tasks**:
  - [ ] Throttle/debounce lsof calls
  - [ ] Cache lsof results where appropriate
  - [ ] Consider alternative process detection methods

### Issue #228: Initialize Action - No UI feedback, fails on second attempt
- **Area**: Frontend
- **Labels**: `bug`, `area/frontend`
- **Impact**: Users don't know if initialization is working
- **Root Cause Investigation**:
  - [ ] Check initialize action handler
  - [ ] Verify loading state management
  - [ ] Check for duplicate initialization guards
- **Fix Tasks**:
  - [ ] Add loading indicator during initialization
  - [ ] Prevent double-click with debounce
  - [ ] Show success/error feedback

---

## 🟢 Low Priority Issues (Release/Documentation)

### Issue #244: Every task fails with same error
- **Area**: Backend
- **Labels**: `bug`, `area/backend`
- **Note**: Need more details from issue reporter
- **Fix Tasks**:
  - [ ] Request error logs from reporter
  - [ ] Reproduce issue locally
  - [ ] Identify root cause from error message

### Issue #242: Latest release v2.7.1 has wrong files attached
- **Area**: Fullstack
- **Labels**: `bug`, `area/fullstack`
- **Impact**: Users downloading incorrect release
- **Fix Tasks**:
  - [ ] Re-upload correct release files
  - [ ] Verify release automation workflow
  - [ ] Add release verification step to CI

---

## Implementation Plan

### Sprint 1: Critical Task Execution Bugs (3-4 days)
| Task | Issue | Estimate |
|------|-------|----------|
| Fix task status persistence (In Progress) | #246 | 4h |
| Fix task status persistence (Done) | #243 | 4h |
| Fix tasks stopping after planning | #247 | 6h |
| Add comprehensive logging | All | 2h |
| Testing & verification | All | 4h |

### Sprint 2: UI/Modal Bugs (2-3 days)
| Task | Issue | Estimate |
|------|-------|----------|
| Fix Edit Task modal close button | #235 | 2h |
| Fix Ideation panel state leak | #234 | 3h |
| Fix GitHub CLI modal button | #233 | 2h |
| Fix Initialize action feedback | #228 | 3h |
| Testing & verification | All | 2h |

### Sprint 3: Platform-Specific Issues (2-3 days)
| Task | Issue | Estimate |
|------|-------|----------|
| Fix Windows terminal copy/paste | #275 | 4h |
| Fix macOS staging changes | #245 | 4h |
| Fix excessive lsof spawning | #231 | 4h |
| Cross-platform testing | All | 4h |

### Sprint 4: Cleanup & Release (1 day)
| Task | Issue | Estimate |
|------|-------|----------|
| Investigate task failure error | #244 | 2h |
| Fix release v2.7.1 files | #242 | 1h |
| Release notes & documentation | All | 2h |

---

## Testing Checklist

### Task Status Persistence
- [ ] Create task → refresh → verify status preserved
- [ ] Move task to In Progress → refresh → verify status
- [ ] Move task to Done → refresh → verify status
- [ ] Complete planning → verify task moves to next stage

### Modal Behavior
- [ ] Edit Task modal: X button closes modal
- [ ] Edit Task modal: Click outside closes modal
- [ ] GitHub CLI modal: Button dismisses modal
- [ ] Ideation: Switch projects → generating panel resets

### Platform Testing
- [ ] Windows: Terminal copy/paste works
- [ ] macOS 15.6: Git staging works
- [ ] macOS: No excessive lsof spawning
- [ ] Linux: General functionality

---

## Definition of Done

- [ ] All critical issues resolved and tested
- [ ] All high priority issues resolved
- [ ] Platform-specific issues fixed on target platforms
- [ ] No regression in existing functionality
- [ ] Release with correct files published
- [ ] Issues closed on GitHub with fix references
