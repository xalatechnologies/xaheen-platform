/**
 * Knowledge Base IPC Handlers
 * Handles reading, writing, and managing project knowledge base files
 */

import { ipcMain, dialog } from 'electron';
import type { BrowserWindow } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { IPC_CHANNELS } from '../../shared/constants';
import type { IPCResult } from '../../shared/types';
import { ensureDir, safeReadFile, safeWriteFile } from '../fs-utils';
import { kbProcessor, type KBDocument, type KBIndex, type KBChunk } from '../kb-processor';
import { getVersionManager, type DocumentVersion, type VersionedDocument, type VersionDiff } from '../kb-version-manager';
import { getExportImportService, type ExportOptions, type ImportOptions, type ImportResult, type ExportManifest } from '../kb-export-import';

/** Knowledge base file categories */
export type KBCategory = 'prd' | 'requirements' | 'data' | 'ui-ux' | 'decisions' | 'tasks';

/** Knowledge base file info */
export interface KBFile {
  name: string;
  path: string;
  relativePath: string;
  category: KBCategory;
  size: number;
  modifiedAt: string;
  isTemplate: boolean;
}

/** Knowledge base file content */
export interface KBFileContent {
  path: string;
  relativePath: string;
  content: string;
  category: KBCategory;
}

/** Template definitions for each category */
const TEMPLATES: Record<KBCategory, { filename: string; content: string }[]> = {
  prd: [
    {
      filename: 'PRD.md',
      content: `# Product Requirements Document (PRD)

## Overview

**Product Name:** [Name]
**Version:** 1.0
**Last Updated:** ${new Date().toISOString().split('T')[0]}

## Problem Statement

[Describe the problem this product solves]

## Goals & Objectives

- [ ] Goal 1
- [ ] Goal 2

## Target Users

| Persona | Description | Needs |
|---------|-------------|-------|
| User 1  |             |       |

## Scope

### In Scope
- 

### Out of Scope
- 

## User Journeys

### Journey 1: [Name]
1. Step 1
2. Step 2

## Success Metrics

| Metric | Target | Measurement |
|--------|--------|-------------|
|        |        |             |

## Constraints & Risks

### Constraints
- 

### Risks
| Risk | Impact | Mitigation |
|------|--------|------------|
|      |        |            |
`
    }
  ],
  requirements: [
    {
      filename: 'SRSD.md',
      content: `# Software Requirements Specification Document (SRSD)

## Functional Requirements

### FR-001: [Requirement Name]
- **Priority:** High/Medium/Low
- **Description:** 
- **Acceptance Criteria:**
  - [ ] Criterion 1
  - [ ] Criterion 2

## Non-Functional Requirements

### NFR-001: Performance
- Response time < 200ms for API calls
- Support 1000 concurrent users

### NFR-002: Security
- All data encrypted at rest and in transit
- OWASP Top 10 compliance

### NFR-003: Accessibility
- WCAG 2.1 AA compliance

## Data Requirements

### DR-001: Data Retention
- User data retained for 7 years
- Logs retained for 90 days

## Integration Requirements

### IR-001: [Integration Name]
- **System:** 
- **Protocol:** REST/GraphQL/gRPC
- **Authentication:** 

## Acceptance Criteria Conventions

- Use Given/When/Then format for complex scenarios
- Each requirement must have measurable acceptance criteria
`
    }
  ],
  data: [
    {
      filename: 'ERD.md',
      content: `# ERD (Entity Relationship Design)

## Source of truth

- \`erd.canvas.json\` is the canonical editable representation (ERD Canvas).
- \`schema.prisma\` and \`erd.mmd\` are generated exports.

## Modeling conventions

- Prefer explicit primary keys.
- Foreign keys must reference a primary key or unique key.
- Many-to-many should be modeled via explicit join tables.

## Entities

| Entity | Description | Key Fields |
|--------|-------------|------------|
|        |             |            |

## Relationships

| From | To | Type | Description |
|------|-----|------|-------------|
|      |     |      |             |

## Invariants

- 
`
    }
  ],
  'ui-ux': [
    {
      filename: 'UX_FLOWS.md',
      content: `# UX Flows

## User Journeys

### Journey 1: [Name]

**Actor:** [User type]
**Goal:** [What they want to achieve]

#### Happy Path
1. User does X
2. System responds with Y
3. User sees Z

#### Edge Cases
- **Empty state:** Show placeholder with CTA
- **Error state:** Display error message with retry option

#### Validation Rules
| Field | Rule | Error Message |
|-------|------|---------------|
|       |      |               |

## Screen Inventory

| Screen | Purpose | Key Components |
|--------|---------|----------------|
|        |         |                |

## State Management

| State | Trigger | Next State |
|-------|---------|------------|
|       |         |            |
`
    },
    {
      filename: 'IA.md',
      content: `# Information Architecture

## Navigation Structure

\`\`\`
App
├── Home
├── Feature A
│   ├── Sub-feature 1
│   └── Sub-feature 2
├── Feature B
└── Settings
    ├── Profile
    └── Preferences
\`\`\`

## Screen Inventory

| Screen | Route | Access Level |
|--------|-------|--------------|
|        |       |              |

## Permissions Matrix

| Role | Feature A | Feature B | Settings |
|------|-----------|-----------|----------|
| Admin | Full | Full | Full |
| User | Read | Read/Write | Own |
| Guest | None | Read | None |
`
    },
    {
      filename: 'COMPONENTS.md',
      content: `# UI Components & Design System

## Design Tokens

### Colors
- Primary: \`--color-primary\`
- Secondary: \`--color-secondary\`
- Error: \`--color-error\`

### Spacing
- xs: 4px
- sm: 8px
- md: 16px
- lg: 24px
- xl: 32px

## Component Contracts

### Button
| Prop | Type | Default | Description |
|------|------|---------|-------------|
| variant | 'primary' \\| 'secondary' | 'primary' | Button style |
| size | 'sm' \\| 'md' \\| 'lg' | 'md' | Button size |
| disabled | boolean | false | Disabled state |

### Input
| Prop | Type | Default | Description |
|------|------|---------|-------------|
| type | string | 'text' | Input type |
| error | string | - | Error message |

## Accessibility Notes

- All interactive elements must be keyboard accessible
- Color contrast ratio minimum 4.5:1
- Focus indicators must be visible
`
    }
  ],
  decisions: [
    {
      filename: 'ADR-001-template.md',
      content: `# ADR-001: [Decision Title]

## Status

Proposed | Accepted | Deprecated | Superseded

## Context

[What is the issue that we're seeing that is motivating this decision or change?]

## Decision

[What is the change that we're proposing and/or doing?]

## Consequences

### Positive
- 

### Negative
- 

### Neutral
- 

## Alternatives Considered

### Option A: [Name]
- **Pros:** 
- **Cons:** 

### Option B: [Name]
- **Pros:** 
- **Cons:** 

## References

- [Link to relevant documentation]
`
    }
  ],
  tasks: [
    {
      filename: 'TASKS.md',
      content: `# Task List

## Backlog

| ID | Title | Priority | Status | Assignee |
|----|-------|----------|--------|----------|
| T-001 | | High/Medium/Low | Todo | |

## In Progress

| ID | Title | Started | Assignee | Notes |
|----|-------|---------|----------|-------|
|    |       |         |          |       |

## Done

| ID | Title | Completed | Notes |
|----|-------|-----------|-------|
|    |       |           |       |

## Task Template

### T-XXX: [Task Title]

**Priority:** High/Medium/Low
**Estimate:** Xh
**Assignee:** 

#### Description
[What needs to be done]

#### Acceptance Criteria
- [ ] Criterion 1
- [ ] Criterion 2

#### Notes
- 
`
    }
  ]
};

function getKBBasePath(projectPath: string): string {
  return path.join(projectPath, 'docs', 'knowledge_base');
}

function getCategoryPath(projectPath: string, category: KBCategory): string {
  return path.join(getKBBasePath(projectPath), category);
}

function determineCategory(relativePath: string): KBCategory {
  const parts = relativePath.split(path.sep);
  if (parts.length > 0) {
    const firstDir = parts[0].toLowerCase();
    if (['prd', 'requirements', 'data', 'ui-ux', 'decisions', 'tasks'].includes(firstDir)) {
      return firstDir as KBCategory;
    }
  }
  return 'prd';
}

export function registerKBHandlers(getMainWindow?: () => BrowserWindow | null): void {
  // List all knowledge base files
  ipcMain.handle(
    IPC_CHANNELS.KB_LIST_FILES,
    async (_event, projectPath: string): Promise<IPCResult<KBFile[]>> => {
      try {
        const kbBasePath = getKBBasePath(projectPath);
        const files: KBFile[] = [];

        if (!fs.existsSync(kbBasePath)) {
          ensureDir(kbBasePath);
          return { success: true, data: [] };
        }

        const categories: KBCategory[] = ['prd', 'requirements', 'data', 'ui-ux', 'decisions', 'tasks'];

        for (const category of categories) {
          const categoryPath = getCategoryPath(projectPath, category);
          if (!fs.existsSync(categoryPath)) {
            ensureDir(categoryPath);
            continue;
          }

          const entries = fs.readdirSync(categoryPath, { withFileTypes: true });
          for (const entry of entries) {
            if (entry.isFile() && (entry.name.endsWith('.md') || entry.name.endsWith('.json'))) {
              const filePath = path.join(categoryPath, entry.name);
              const stats = fs.statSync(filePath);
              const relativePath = path.join(category, entry.name);

              files.push({
                name: entry.name,
                path: filePath,
                relativePath,
                category,
                size: stats.size,
                modifiedAt: stats.mtime.toISOString(),
                isTemplate: entry.name.includes('template') || entry.name.includes('TEMPLATE')
              });
            }
          }
        }

        return { success: true, data: files };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to list knowledge base files';
        console.error('[KB] List files error:', message);
        return { success: false, error: message };
      }
    }
  );

  // Read a knowledge base file
  ipcMain.handle(
    IPC_CHANNELS.KB_READ_FILE,
    async (_event, projectPath: string, relativePath: string): Promise<IPCResult<KBFileContent>> => {
      try {
        const kbBasePath = getKBBasePath(projectPath);
        const filePath = path.join(kbBasePath, relativePath);

        if (!fs.existsSync(filePath)) {
          return { success: false, error: 'File not found' };
        }

        const content = safeReadFile(filePath) || '';
        const category = determineCategory(relativePath);

        return {
          success: true,
          data: {
            path: filePath,
            relativePath,
            content,
            category
          }
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to read file';
        console.error('[KB] Read file error:', message);
        return { success: false, error: message };
      }
    }
  );

  // Write/save a knowledge base file
  ipcMain.handle(
    IPC_CHANNELS.KB_WRITE_FILE,
    async (_event, projectPath: string, relativePath: string, content: string): Promise<IPCResult<void>> => {
      try {
        const kbBasePath = getKBBasePath(projectPath);
        const filePath = path.join(kbBasePath, relativePath);
        const dirPath = path.dirname(filePath);

        ensureDir(dirPath);
        safeWriteFile(filePath, content);

        // Auto-save version
        try {
          const category = determineCategory(relativePath);
          const filename = path.basename(relativePath, path.extname(relativePath));
          const versionManager = getVersionManager(projectPath);
          versionManager.saveVersion(category, filename, content, 'Auto-saved');
        } catch (versionError) {
          console.error('[KB] Failed to save version:', versionError);
          // Don't fail the write operation if versioning fails
        }

        return { success: true };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to write file';
        console.error('[KB] Write file error:', message);
        return { success: false, error: message };
      }
    }
  );

  // Delete a knowledge base file
  ipcMain.handle(
    IPC_CHANNELS.KB_DELETE_FILE,
    async (_event, projectPath: string, relativePath: string): Promise<IPCResult<void>> => {
      try {
        const kbBasePath = getKBBasePath(projectPath);
        const filePath = path.join(kbBasePath, relativePath);

        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }

        return { success: true };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to delete file';
        console.error('[KB] Delete file error:', message);
        return { success: false, error: message };
      }
    }
  );

  // Select and upload a file
  ipcMain.handle(
    IPC_CHANNELS.KB_SELECT_UPLOAD,
    async (_event, projectPath: string, category: KBCategory): Promise<IPCResult<KBFileContent | null>> => {
      console.log('[KB] selectUpload called with:', { projectPath, category });
      
      try {
        if (!projectPath) {
          return { success: false, error: 'Project path is required' };
        }

        const mainWindow = getMainWindow?.();
        console.log('[KB] Opening file dialog, mainWindow:', !!mainWindow);
        
        const dialogOptions: Electron.OpenDialogOptions = {
          properties: ['openFile'],
          filters: [
            { name: 'Markdown', extensions: ['md', 'markdown'] },
            { name: 'JSON', extensions: ['json'] },
            { name: 'Text', extensions: ['txt'] },
            { name: 'All Files', extensions: ['*'] }
          ],
          title: 'Select Knowledge Base File to Upload'
        };

        const result = mainWindow
          ? await dialog.showOpenDialog(mainWindow, dialogOptions)
          : await dialog.showOpenDialog(dialogOptions);

        console.log('[KB] Dialog result:', { canceled: result.canceled, fileCount: result.filePaths.length });

        if (result.canceled || result.filePaths.length === 0) {
          return { success: true, data: null };
        }

        const sourcePath = result.filePaths[0];
        const fileName = path.basename(sourcePath);
        
        console.log('[KB] Reading file:', sourcePath);
        
        if (!fs.existsSync(sourcePath)) {
          return { success: false, error: `File not found: ${sourcePath}` };
        }
        
        const content = fs.readFileSync(sourcePath, 'utf-8');
        console.log('[KB] File read successfully, size:', content.length);

        // Save to knowledge base
        const kbBasePath = getKBBasePath(projectPath);
        const categoryPath = getCategoryPath(projectPath, category);
        ensureDir(categoryPath);

        const destPath = path.join(categoryPath, fileName);
        const relativePath = path.join(category, fileName);
        safeWriteFile(destPath, content);

        return {
          success: true,
          data: {
            path: destPath,
            relativePath,
            content,
            category
          }
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to upload file';
        console.error('[KB] Upload error:', message);
        return { success: false, error: message };
      }
    }
  );

  // Create file from template
  ipcMain.handle(
    IPC_CHANNELS.KB_CREATE_FROM_TEMPLATE,
    async (_event, projectPath: string, category: KBCategory, templateIndex: number = 0): Promise<IPCResult<KBFileContent>> => {
      try {
        const templates = TEMPLATES[category];
        if (!templates || templates.length === 0) {
          return { success: false, error: `No templates available for category: ${category}` };
        }

        const template = templates[templateIndex] || templates[0];
        const categoryPath = getCategoryPath(projectPath, category);
        ensureDir(categoryPath);

        const filePath = path.join(categoryPath, template.filename);
        const relativePath = path.join(category, template.filename);

        // Don't overwrite existing files
        if (fs.existsSync(filePath)) {
          const content = safeReadFile(filePath) || '';
          return {
            success: true,
            data: {
              path: filePath,
              relativePath,
              content,
              category
            }
          };
        }

        safeWriteFile(filePath, template.content);

        return {
          success: true,
          data: {
            path: filePath,
            relativePath,
            content: template.content,
            category
          }
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to create from template';
        console.error('[KB] Create from template error:', message);
        return { success: false, error: message };
      }
    }
  );

  // Process and convert a document with AI
  ipcMain.handle(
    IPC_CHANNELS.KB_PROCESS_DOCUMENT,
    async (
      _event,
      projectPath: string,
      content: string,
      category: KBCategory,
      filename: string,
      convert: boolean = true
    ): Promise<IPCResult<{ convertedContent: string; document: KBDocument }>> => {
      try {
        const mainWindow = getMainWindow?.();
        
        const onProgress = (progress: { stage: string; message: string; progress?: number }): void => {
          if (mainWindow) {
            mainWindow.webContents.send(IPC_CHANNELS.KB_PROCESSING_PROGRESS, progress);
          }
        };

        const result = await kbProcessor.processDocument(
          projectPath,
          content,
          category,
          filename,
          convert,
          onProgress
        );

        return { success: true, data: result };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to process document';
        console.error('[KB] Process document error:', message);
        return { success: false, error: message };
      }
    }
  );

  // Semantic search across knowledge base
  ipcMain.handle(
    IPC_CHANNELS.KB_SEARCH,
    async (
      _event,
      projectPath: string,
      query: string,
      limit: number = 10
    ): Promise<IPCResult<Array<{ chunk: KBChunk; score: number }>>> => {
      try {
        const results = await kbProcessor.search(projectPath, query, limit);
        return { success: true, data: results };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Search failed';
        console.error('[KB] Search error:', message);
        return { success: false, error: message };
      }
    }
  );

  // Get knowledge base index
  ipcMain.handle(
    IPC_CHANNELS.KB_GET_INDEX,
    async (_event, projectPath: string): Promise<IPCResult<KBIndex>> => {
      try {
        const index = await kbProcessor.loadIndex(projectPath);
        return { success: true, data: index };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to load index';
        console.error('[KB] Get index error:', message);
        return { success: false, error: message };
      }
    }
  );

  // Semantic search by category (Supabase vector search)
  ipcMain.handle(
    IPC_CHANNELS.KB_SEARCH_BY_CATEGORY,
    async (
      _event,
      query: string,
      category: string,
      options?: { limit?: number; threshold?: number; projectId?: string }
    ): Promise<IPCResult<any[]>> => {
      try {
        const { getSemanticSearchService } = await import('../semantic-search-service');
        const searchService = getSemanticSearchService();
        
        if (!searchService.isAvailable()) {
          return {
            success: false,
            error: 'Semantic search not available. Configure Supabase credentials and embedding provider.'
          };
        }

        const results = await searchService.searchByCategory(query, category, options);
        return { success: true, data: results };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Semantic search failed';
        console.error('[KB] Semantic search by category error:', message);
        return { success: false, error: message };
      }
    }
  );

  // Semantic search across multiple categories
  ipcMain.handle(
    IPC_CHANNELS.KB_SEARCH_MULTIPLE_CATEGORIES,
    async (
      _event,
      query: string,
      categories: string[],
      options?: { limit?: number; threshold?: number; projectId?: string }
    ): Promise<IPCResult<any[]>> => {
      try {
        const { getSemanticSearchService } = await import('../semantic-search-service');
        const searchService = getSemanticSearchService();
        
        if (!searchService.isAvailable()) {
          return {
            success: false,
            error: 'Semantic search not available. Configure Supabase credentials and embedding provider.'
          };
        }

        const results = await searchService.searchMultipleCategories(query, categories, options);
        return { success: true, data: results };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Semantic search failed';
        console.error('[KB] Semantic search multiple categories error:', message);
        return { success: false, error: message };
      }
    }
  );

  // Get semantic search status
  ipcMain.handle(
    IPC_CHANNELS.KB_SEARCH_STATUS,
    async (): Promise<IPCResult<{
      available: boolean;
      embeddingProvider?: string;
      supabaseConfigured: boolean;
    }>> => {
      try {
        const { getSemanticSearchService } = await import('../semantic-search-service');
        const searchService = getSemanticSearchService();
        const status = searchService.getStatus();
        
        return { success: true, data: status };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to get search status';
        console.error('[KB] Search status error:', message);
        return { success: false, error: message };
      }
    }
  );

  // Version Management Handlers

  // Save a new version
  ipcMain.handle(
    IPC_CHANNELS.KB_VERSION_SAVE,
    async (
      _event,
      projectPath: string,
      category: string,
      title: string,
      content: string,
      message?: string,
      author?: string
    ): Promise<IPCResult<DocumentVersion | null>> => {
      try {
        const versionManager = getVersionManager(projectPath);
        const version = versionManager.saveVersion(category, title, content, message, author);
        return { success: true, data: version };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Failed to save version';
        console.error('[KB] Version save error:', errorMsg);
        return { success: false, error: errorMsg };
      }
    }
  );

  // Get version history
  ipcMain.handle(
    IPC_CHANNELS.KB_VERSION_HISTORY,
    async (
      _event,
      projectPath: string,
      category: string,
      title: string
    ): Promise<IPCResult<VersionedDocument | null>> => {
      try {
        const versionManager = getVersionManager(projectPath);
        const history = versionManager.getVersionHistory(category, title);
        return { success: true, data: history };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Failed to get version history';
        console.error('[KB] Version history error:', errorMsg);
        return { success: false, error: errorMsg };
      }
    }
  );

  // Get specific version content
  ipcMain.handle(
    IPC_CHANNELS.KB_VERSION_GET,
    async (
      _event,
      projectPath: string,
      category: string,
      title: string,
      versionId: string
    ): Promise<IPCResult<string | null>> => {
      try {
        const versionManager = getVersionManager(projectPath);
        const content = versionManager.getVersion(category, title, versionId);
        return { success: true, data: content };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Failed to get version';
        console.error('[KB] Version get error:', errorMsg);
        return { success: false, error: errorMsg };
      }
    }
  );

  // Compare two versions
  ipcMain.handle(
    IPC_CHANNELS.KB_VERSION_COMPARE,
    async (
      _event,
      projectPath: string,
      category: string,
      title: string,
      versionId1: string,
      versionId2: string
    ): Promise<IPCResult<VersionDiff | null>> => {
      try {
        const versionManager = getVersionManager(projectPath);
        const diff = versionManager.compareVersions(category, title, versionId1, versionId2);
        return { success: true, data: diff };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Failed to compare versions';
        console.error('[KB] Version compare error:', errorMsg);
        return { success: false, error: errorMsg };
      }
    }
  );

  // Delete a version
  ipcMain.handle(
    IPC_CHANNELS.KB_VERSION_DELETE,
    async (
      _event,
      projectPath: string,
      category: string,
      title: string,
      versionId: string
    ): Promise<IPCResult<boolean>> => {
      try {
        const versionManager = getVersionManager(projectPath);
        const deleted = versionManager.deleteVersion(category, title, versionId);
        return { success: true, data: deleted };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Failed to delete version';
        console.error('[KB] Version delete error:', errorMsg);
        return { success: false, error: errorMsg };
      }
    }
  );

  // List all versioned documents
  ipcMain.handle(
    IPC_CHANNELS.KB_VERSION_LIST_ALL,
    async (_event, projectPath: string): Promise<IPCResult<VersionedDocument[]>> => {
      try {
        const versionManager = getVersionManager(projectPath);
        const documents = versionManager.getAllVersionedDocuments();
        return { success: true, data: documents };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Failed to list versions';
        console.error('[KB] Version list error:', errorMsg);
        return { success: false, error: errorMsg };
      }
    }
  );

  // Prune old versions
  ipcMain.handle(
    IPC_CHANNELS.KB_VERSION_PRUNE,
    async (
      _event,
      projectPath: string,
      category: string,
      title: string,
      keepCount: number = 10
    ): Promise<IPCResult<number>> => {
      try {
        const versionManager = getVersionManager(projectPath);
        const pruned = versionManager.pruneVersions(category, title, keepCount);
        return { success: true, data: pruned };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Failed to prune versions';
        console.error('[KB] Version prune error:', errorMsg);
        return { success: false, error: errorMsg };
      }
    }
  );

  // Export/Import Handlers

  // Export entire KB or specific categories
  ipcMain.handle(
    IPC_CHANNELS.KB_EXPORT,
    async (
      _event,
      projectPath: string,
      options?: ExportOptions
    ): Promise<IPCResult<string>> => {
      try {
        const mainWindow = getMainWindow?.();
        const exportService = getExportImportService(projectPath);

        // Send progress updates
        if (mainWindow) {
          mainWindow.webContents.send(IPC_CHANNELS.KB_EXPORT_PROGRESS, {
            stage: 'preparing',
            message: 'Preparing export...'
          });
        }

        const archivePath = await exportService.export(options);

        if (mainWindow) {
          mainWindow.webContents.send(IPC_CHANNELS.KB_EXPORT_PROGRESS, {
            stage: 'complete',
            message: 'Export complete',
            path: archivePath
          });
        }

        return { success: true, data: archivePath };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Export failed';
        console.error('[KB] Export error:', errorMsg);
        return { success: false, error: errorMsg };
      }
    }
  );

  // Export specific documents
  ipcMain.handle(
    IPC_CHANNELS.KB_EXPORT_DOCUMENTS,
    async (
      _event,
      projectPath: string,
      documents: Array<{ category: string; filename: string }>,
      outputPath?: string,
      includeVersions?: boolean
    ): Promise<IPCResult<string>> => {
      try {
        const mainWindow = getMainWindow?.();
        const exportService = getExportImportService(projectPath);

        if (mainWindow) {
          mainWindow.webContents.send(IPC_CHANNELS.KB_EXPORT_PROGRESS, {
            stage: 'preparing',
            message: `Exporting ${documents.length} document(s)...`
          });
        }

        const archivePath = await exportService.exportDocuments(
          documents,
          outputPath,
          includeVersions
        );

        if (mainWindow) {
          mainWindow.webContents.send(IPC_CHANNELS.KB_EXPORT_PROGRESS, {
            stage: 'complete',
            message: 'Export complete',
            path: archivePath
          });
        }

        return { success: true, data: archivePath };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Export failed';
        console.error('[KB] Export documents error:', errorMsg);
        return { success: false, error: errorMsg };
      }
    }
  );

  // Import KB from archive
  ipcMain.handle(
    IPC_CHANNELS.KB_IMPORT,
    async (
      _event,
      projectPath: string,
      archivePath: string,
      options?: ImportOptions
    ): Promise<IPCResult<ImportResult>> => {
      try {
        const mainWindow = getMainWindow?.();
        const exportService = getExportImportService(projectPath);

        if (mainWindow) {
          mainWindow.webContents.send(IPC_CHANNELS.KB_IMPORT_PROGRESS, {
            stage: 'extracting',
            message: 'Extracting archive...'
          });
        }

        const result = await exportService.import(archivePath, options);

        if (mainWindow) {
          mainWindow.webContents.send(IPC_CHANNELS.KB_IMPORT_PROGRESS, {
            stage: 'complete',
            message: `Import complete: ${result.imported} imported, ${result.skipped} skipped`,
            result
          });
        }

        return { success: true, data: result };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Import failed';
        console.error('[KB] Import error:', errorMsg);
        return { success: false, error: errorMsg };
      }
    }
  );

  // Preview import (validate and show conflicts without importing)
  ipcMain.handle(
    IPC_CHANNELS.KB_IMPORT_PREVIEW,
    async (
      _event,
      projectPath: string,
      archivePath: string
    ): Promise<IPCResult<ExportManifest | null>> => {
      try {
        const exportService = getExportImportService(projectPath);
        const manifest = await exportService.getArchiveInfo(archivePath);
        return { success: true, data: manifest };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Preview failed';
        console.error('[KB] Import preview error:', errorMsg);
        return { success: false, error: errorMsg };
      }
    }
  );

  // Get archive info
  ipcMain.handle(
    IPC_CHANNELS.KB_GET_ARCHIVE_INFO,
    async (
      _event,
      projectPath: string,
      archivePath: string
    ): Promise<IPCResult<ExportManifest | null>> => {
      try {
        const exportService = getExportImportService(projectPath);
        const info = await exportService.getArchiveInfo(archivePath);
        return { success: true, data: info };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Failed to get archive info';
        console.error('[KB] Get archive info error:', errorMsg);
        return { success: false, error: errorMsg };
      }
    }
  );

  // Auto-populate KB from project files
  ipcMain.handle(
    IPC_CHANNELS.KB_AUTO_POPULATE,
    async (
      _event,
      projectPath: string,
      projectName: string,
      options?: Partial<{
        markdown: boolean;
        codeComments: boolean;
        gitHistory: boolean;
        tests: boolean;
        config: boolean;
      }>
    ) => {
      try {
        const mainWindow = getMainWindow?.();
        const { autoPopulateKB } = await import('../kb-auto-populator');

        if (mainWindow) {
          mainWindow.webContents.send(IPC_CHANNELS.KB_AUTO_POPULATE_PROGRESS, {
            stage: 'scanning',
            message: 'Scanning project for knowledge sources...'
          });
        }

        const result = await autoPopulateKB(projectPath, projectName, options);

        if (mainWindow) {
          mainWindow.webContents.send(IPC_CHANNELS.KB_AUTO_POPULATE_COMPLETE, {
            result
          });
        }

        return { success: true, data: result };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Auto-population failed';
        console.error('[KB] Auto-populate error:', errorMsg);
        return { success: false, error: errorMsg };
      }
    }
  );

  // AI Summarization Handlers

  // Summarize a single document
  ipcMain.handle(
    IPC_CHANNELS.KB_SUMMARIZE_DOCUMENT,
    async (
      _event,
      projectPath: string,
      category: string,
      title: string
    ) => {
      try {
        const { KBAISummarizer } = await import('../kb-ai-summarizer');
        const summarizer = new KBAISummarizer();

        if (!summarizer.isAvailable()) {
          return {
            success: false,
            error: 'AI summarization not available (ANTHROPIC_API_KEY not set)'
          };
        }

        const kbPath = path.join(projectPath, 'docs', 'knowledge_base');
        const filePath = path.join(kbPath, category, `${title}.md`);

        if (!existsSync(filePath)) {
          return { success: false, error: 'Document not found' };
        }

        const content = readFileSync(filePath, 'utf-8');
        const result = await summarizer.summarizeDocument(content, category, title);

        return result;
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Summarization failed';
        console.error('[KB] Summarize document error:', errorMsg);
        return { success: false, error: errorMsg };
      }
    }
  );

  // Summarize all documents in a category
  ipcMain.handle(
    IPC_CHANNELS.KB_SUMMARIZE_CATEGORY,
    async (
      _event,
      projectPath: string,
      category: string
    ) => {
      try {
        const mainWindow = getMainWindow?.();
        const { KBAISummarizer } = await import('../kb-ai-summarizer');
        const summarizer = new KBAISummarizer();

        if (!summarizer.isAvailable()) {
          return {
            success: false,
            error: 'AI summarization not available (ANTHROPIC_API_KEY not set)'
          };
        }

        const kbPath = path.join(projectPath, 'docs', 'knowledge_base');

        const result = await summarizer.summarizeCategory(
          kbPath,
          category,
          (current, total, file) => {
            if (mainWindow) {
              mainWindow.webContents.send(IPC_CHANNELS.KB_SUMMARIZE_PROGRESS, {
                stage: category,
                current,
                total,
                file
              });
            }
          }
        );

        if (mainWindow) {
          mainWindow.webContents.send(IPC_CHANNELS.KB_SUMMARIZE_COMPLETE, {
            category,
            result
          });
        }

        return { success: true, data: result };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Category summarization failed';
        console.error('[KB] Summarize category error:', errorMsg);
        return { success: false, error: errorMsg };
      }
    }
  );

  // Summarize all KB documents
  ipcMain.handle(
    IPC_CHANNELS.KB_SUMMARIZE_ALL,
    async (_event, projectPath: string) => {
      try {
        const mainWindow = getMainWindow?.();
        const { summarizeAllKBDocuments } = await import('../kb-ai-summarizer');

        const result = await summarizeAllKBDocuments(
          projectPath,
          (stage, current, total, detail) => {
            if (mainWindow) {
              mainWindow.webContents.send(IPC_CHANNELS.KB_SUMMARIZE_PROGRESS, {
                stage,
                current,
                total,
                detail
              });
            }
          }
        );

        if (mainWindow) {
          mainWindow.webContents.send(IPC_CHANNELS.KB_SUMMARIZE_COMPLETE, {
            result
          });
        }

        return { success: true, data: result };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Full summarization failed';
        console.error('[KB] Summarize all error:', errorMsg);
        return { success: false, error: errorMsg };
      }
    }
  );

  // Auto-generate documentation from code
  ipcMain.handle(
    IPC_CHANNELS.KB_AUTO_DOCUMENT,
    async (_event, projectPath: string) => {
      try {
        const mainWindow = getMainWindow?.();
        const { autoGenerateDocumentation } = await import('../kb-auto-documenter');

        const result = await autoGenerateDocumentation(projectPath);

        if (mainWindow) {
          mainWindow.webContents.send(IPC_CHANNELS.KB_AUTO_DOCUMENT_COMPLETE, {
            result
          });
        }

        return { success: true, data: result };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Auto-documentation failed';
        console.error('[KB] Auto-document error:', errorMsg);
        return { success: false, error: errorMsg };
      }
    }
  );
}
